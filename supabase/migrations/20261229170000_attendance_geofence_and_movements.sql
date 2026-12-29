-- Isolated QA required before rollout. Preserve existing pointages and their staff/ERP links.
begin;
create table public.attendance_site_config(
 id integer primary key check(id=1), lat double precision not null check(lat between -90 and 90),
 lon double precision not null check(lon between -180 and 180), accuracy_m double precision not null check(accuracy_m>0 and accuracy_m<=20),
 radius_m integer not null default 50 check(radius_m=50),
 updated_by uuid references public.profiles(id) on delete set null, updated_at timestamptz not null default now()
);
create table public.attendance_reception(
 account_id uuid primary key references public.profiles(id) on delete cascade,
 enabled boolean not null default true, updated_by uuid references public.profiles(id) on delete set null, updated_at timestamptz not null default now()
);
create table public.attendance_movements(
 id uuid primary key default gen_random_uuid(), pointage_id uuid not null references public.pointages(id) on delete restrict,
 reason text not null check(reason in ('pause','commission','mission','rendez_vous','autre')),
 note text not null default '' check(char_length(note)<=500),
 out_at timestamptz not null, return_at timestamptz,
 out_by uuid references public.profiles(id) on delete set null, return_by uuid references public.profiles(id) on delete set null,
 out_mode text not null check(out_mode in ('self','reception')), return_mode text check(return_mode in ('self','reception')),
 check(return_at is null or return_at>=out_at)
);
create unique index attendance_one_open_movement on public.attendance_movements(pointage_id) where return_at is null;
create table public.attendance_events(
 id uuid primary key default gen_random_uuid(), pointage_id uuid not null references public.pointages(id) on delete restrict,
 member_id uuid not null references public.membres(id) on delete restrict,
 action text not null check(action in ('arrivee','depart','sortie','retour')), occurred_at timestamptz not null,
 actor_id uuid references public.profiles(id) on delete set null, mode text not null check(mode in ('self','reception')),
 movement_id uuid references public.attendance_movements(id) on delete restrict,
 distance_m integer, accuracy_m integer, check(distance_m is null or distance_m>=0),check(accuracy_m is null or accuracy_m>=0)
);
create index attendance_events_member_time on public.attendance_events(member_id,occurred_at desc);
alter table public.attendance_site_config enable row level security;
alter table public.attendance_reception enable row level security;
alter table public.attendance_movements enable row level security;
alter table public.attendance_events enable row level security;
revoke all on public.attendance_site_config,public.attendance_reception,public.attendance_movements,public.attendance_events from public,anon,authenticated;
grant select,insert,update on public.attendance_site_config,public.attendance_reception,public.attendance_movements to service_role;
grant select,insert on public.attendance_events to service_role;

-- Prevent direct browser mutation bypass. All writes must use authenticated server actions.
revoke insert,update,delete on public.pointages from public,anon,authenticated;
drop policy if exists pointages_ecriture on public.pointages;
drop policy if exists pointages_modification on public.pointages;
drop policy if exists pointages_suppression on public.pointages;
-- Retire the old service RPC as well: stale deployment URLs must not bypass the new rule.
revoke all on function public.record_attendance(uuid,text,uuid,date,time) from public,anon,authenticated,service_role;
-- Existing session restriction remains in place. The narrowly scoped helper only answers
-- whether the signed-in account can read a referenced staff member's attendance.
create or replace function tv_access_private.attendance_can_read(p_member uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role<>'en_attente' and (
 p.role in ('admin','rh') or 'president_directeur_general'=any(p.role_metiers)
 or exists(select 1 from public.attendance_reception r join public.staff_account_links l on l.account_id=r.account_id join public.membres m on m.id=l.member_id where r.account_id=p.id and r.enabled and m.statut='actif')
 or exists(select 1 from public.staff_account_links l where l.account_id=p.id and l.member_id=p_member)));
$$;
revoke all on function tv_access_private.attendance_can_read(uuid) from public,anon;
grant execute on function tv_access_private.attendance_can_read(uuid) to authenticated;
drop policy if exists pointages_lecture on public.pointages;
create policy pointages_lecture on public.pointages for select to authenticated using(tv_access_private.attendance_can_read(membre_id));

create or replace function public.attendance_configure_site(p_actor uuid,p_lat double precision,p_lon double precision,p_accuracy double precision,p_measured_at timestamptz)
returns public.attendance_site_config language plpgsql security invoker set search_path='' as $$
declare result public.attendance_site_config;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administration requise.';end if;
 if p_lat is null or p_lon is null or p_accuracy is null or p_measured_at is null or not(p_lat between -90 and 90 and p_lon between -180 and 180 and p_accuracy>0 and p_accuracy<=20)
 or p_measured_at<clock_timestamp()-interval '60 seconds' or p_measured_at>clock_timestamp()+interval '10 seconds' then raise exception using errcode='23514',message='Position récente et précise (20 m maximum) nécessaire.';end if;
 insert into public.attendance_site_config(id,lat,lon,accuracy_m,updated_by,updated_at) values(1,p_lat,p_lon,p_accuracy,p_actor,clock_timestamp())
 on conflict(id) do update set lat=excluded.lat,lon=excluded.lon,accuracy_m=excluded.accuracy_m,updated_at=excluded.updated_at,updated_by=excluded.updated_by returning * into result;
 return result;
end $$;
create or replace function public.attendance_set_reception(p_actor uuid,p_account uuid,p_enabled boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administration requise.';end if;
 if p_enabled is null or not exists(select 1 from public.profiles p join public.staff_account_links l on l.account_id=p.id join public.membres m on m.id=l.member_id where p.id=p_account and p.role<>'en_attente' and m.statut='actif') then raise exception using errcode='23514',message='Compte professionnel actif lié au personnel requis.';end if;
 insert into public.attendance_reception(account_id,enabled,updated_by,updated_at) values(p_account,p_enabled,p_actor,clock_timestamp()) on conflict(account_id) do update set enabled=excluded.enabled,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
 return true;
end $$;

create or replace function public.attendance_record(
 p_actor uuid,p_member uuid,p_action text,p_mode text,p_reason text,p_note text,p_lat double precision,p_lon double precision,p_accuracy double precision,p_measured_at timestamptz
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare site public.attendance_site_config; staff public.membres; attendance public.pointages; movement public.attendance_movements; t timestamptz; d date; h time; distance double precision; delta double precision; evt uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role<>'en_attente') then raise exception using errcode='42501',message='Compte actif requis.';end if;
 if p_action is null or p_action not in ('arrivee','depart','sortie','retour') or p_mode is null or p_mode not in ('self','reception') then raise exception using errcode='23514',message='Action invalide.';end if;
 if p_mode='self' then
  if not exists(select 1 from public.staff_account_links where account_id=p_actor and member_id=p_member) then raise exception using errcode='42501',message='Pointage personnel uniquement.';end if;
  select * into site from public.attendance_site_config where id=1 for share;
  if not found then raise exception using errcode='23514',message='Site de pointage non configuré.';end if;
  if p_lat is null or p_lon is null or p_accuracy is null or p_measured_at is null or not(p_lat between -90 and 90 and p_lon between -180 and 180 and p_accuracy>0 and p_accuracy<=25)
   or p_measured_at<clock_timestamp()-interval '60 seconds' or p_measured_at>clock_timestamp()+interval '10 seconds' then raise exception using errcode='23514',message='Position récente et précise requise. Adressez-vous à l’accueil si nécessaire.';end if;
  delta:=power(sin(radians(p_lat-site.lat)/2),2)+cos(radians(site.lat))*cos(radians(p_lat))*power(sin(radians(p_lon-site.lon)/2),2);
  distance:=6371000*2*asin(sqrt(least(1.0,greatest(0.0,delta))));
  if distance+p_accuracy+site.accuracy_m>site.radius_m then raise exception using errcode='23514',message='Position hors zone de 50 mètres ou précision insuffisante. Adressez-vous à l’accueil.';end if;
 else
  if not exists(select 1 from public.attendance_reception r join public.staff_account_links l on l.account_id=r.account_id join public.membres m on m.id=l.member_id where r.account_id=p_actor and r.enabled and m.statut='actif') then raise exception using errcode='42501',message='Habilitation accueil requise.';end if;
 end if;
 select * into staff from public.membres where id=p_member for update;
 if not found or staff.statut<>'actif' then raise exception using errcode='23514',message='Collaborateur actif introuvable.';end if;
 t:=clock_timestamp();d:=(t at time zone 'Africa/Libreville')::date;h:=(t at time zone 'Africa/Libreville')::time;
 select * into attendance from public.pointages where membre_id=p_member and arrivee is not null and depart is null order by jour desc limit 1 for update;
 if p_action='arrivee' then
  if attendance.id is not null then raise exception using errcode='23514',message='Une présence est déjà ouverte.';end if;
  select * into attendance from public.pointages where membre_id=p_member and jour=d for update;
  if attendance.id is not null and attendance.arrivee is not null then raise exception using errcode='23514',message='Arrivée déjà enregistrée pour cette journée.';end if;
  if attendance.id is null then
   insert into public.pointages(membre_id,jour,arrivee,arrivee_by) values(p_member,d,h,p_actor) returning * into attendance;
  else update public.pointages set arrivee=h,arrivee_by=p_actor where id=attendance.id returning * into attendance;end if;
 else
  if attendance.id is null then raise exception using errcode='23514',message='Enregistrez votre arrivée avant cette action.';end if;
  if p_mode='self' and (attendance.jour+attendance.arrivee) at time zone 'Africa/Libreville'<t-interval '24 hours' then raise exception using errcode='23514',message='Présence ancienne non clôturée. Demandez une régularisation à l’accueil.';end if;
  select * into movement from public.attendance_movements where pointage_id=attendance.id and return_at is null for update;
  if p_action='sortie' then
   if movement.id is not null then raise exception using errcode='23514',message='Une sortie est déjà ouverte.';end if;
   if p_reason is null or p_reason not in ('pause','commission','mission','rendez_vous','autre') or char_length(coalesce(p_note,''))>500 or (p_reason='autre' and char_length(trim(coalesce(p_note,'')))=0) then raise exception using errcode='23514',message='Motif de sortie requis.';end if;
   insert into public.attendance_movements(pointage_id,reason,note,out_at,out_by,out_mode) values(attendance.id,p_reason,trim(coalesce(p_note,'')),t,p_actor,p_mode) returning * into movement;
  elsif p_action='retour' then
   if movement.id is null then raise exception using errcode='23514',message='Aucune sortie en cours.';end if;
   update public.attendance_movements set return_at=t,return_by=p_actor,return_mode=p_mode where id=movement.id returning * into movement;
  elsif p_action='depart' then
   if movement.id is not null then raise exception using errcode='23514',message='Enregistrez le retour avant le départ définitif.';end if;
   update public.pointages set depart=h,depart_by=p_actor where id=attendance.id returning * into attendance;
  end if;
 end if;
 insert into public.attendance_events(pointage_id,member_id,action,occurred_at,actor_id,mode,movement_id,distance_m,accuracy_m)
 values(attendance.id,p_member,p_action,t,p_actor,p_mode,movement.id,case when p_mode='self' then round(distance)::integer else null end,case when p_mode='self' then ceil(p_accuracy)::integer else null end) returning id into evt;
 return jsonb_build_object('pointage',to_jsonb(attendance),'movement',case when movement.id is null then null else to_jsonb(movement) end,'eventId',evt,'occurredAt',t);
end $$;
revoke all on function public.attendance_configure_site(uuid,double precision,double precision,double precision,timestamptz), public.attendance_set_reception(uuid,uuid,boolean), public.attendance_record(uuid,uuid,text,text,text,text,double precision,double precision,double precision,timestamptz) from public,anon,authenticated;
grant execute on function public.attendance_configure_site(uuid,double precision,double precision,double precision,timestamptz), public.attendance_set_reception(uuid,uuid,boolean), public.attendance_record(uuid,uuid,text,text,text,text,double precision,double precision,double precision,timestamptz) to service_role;
commit;
