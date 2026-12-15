-- Additive catalogue and public staff requests. No role or account is granted by a public request.
create table if not exists public.tv_show_catalog (
 id text primary key check(id~'^[a-z0-9][a-z0-9-]{0,62}$' and id<>'custom'),
 name text not null check(length(trim(name)) between 1 and 70 and position(' · ' in name)=0),
 description text not null default '' check(length(description)<=180),
 aliases text[] not null default '{}' check(cardinality(aliases)<=40),
 start_time time,
 minutes integer check(minutes between 1 and 1440),
 schedule text check(schedule in ('week','sunday')),
 archived boolean not null default false,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid references public.profiles(id) on delete set null,
 check(schedule is null or (start_time is not null and minutes is not null))
);
alter table public.tv_show_catalog enable row level security;
revoke all on public.tv_show_catalog from public,anon,authenticated;
grant select,insert,update on public.tv_show_catalog to service_role;
insert into public.tv_show_catalog(id,name,description,aliases,start_time,minutes,schedule,archived) values
('mid-info','Mid’Info','Information',array['Mid''Info de la semaine','Mid Infos'],'12:00',180,'week',false),
('parlons-en','Parlons-en','Débat citoyen',array[]::text[],'17:00',120,'week',false),
('120-minutes','120 Minutes d’infos','Actualité',array['Cent Vingt Minutes d''Infos','120 Minutes','120'],'19:50',120,'week',false),
('actu','Restez avec l’actu','Actualité du soir',array['Restez avec l''Actu du Soir','Restons avec l’actu'],'22:00',120,'week',false),
('12-45','Le 12’45','Journal',array['12’45','12h45','Le 12h45'],'12:45',45,'sunday',false),
('empreinte','Empreinte','Magazine',array[]::text[],'15:30',60,'sunday',false),
('chez-vous','On vient chez vous','Proximité et terrain',array[]::text[],'17:00',90,'sunday',false),
('sport-plus','Sport+','Sport',array['Sport Plus'],null,null,null,false),
('direct','Le Direct de l’Info','Direct',array['Le Direct de l''Infos'],null,null,null,false),
('week','Info du Week','Information',array[]::text[],null,null,null,true),
('coeur','À cœur ouvert du samedi','Entretien',array[]::text[],null,null,null,true),
('afrique','Le Débat d’Afrique','Débat',array[]::text[],null,null,null,true),
('soir','Le Débat du Soir','Débat',array[]::text[],null,null,null,true)
on conflict(id) do nothing;
create or replace function public.normalize_tv_show(p_name text) returns text language sql immutable strict set search_path='' as $fn$
 select regexp_replace(translate(replace(lower(p_name),'œ','oe'),'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ','aaaaaaceeeeiiiinooooouuuuyy'),'[^a-z0-9]','','g')
$fn$;
revoke all on function public.normalize_tv_show(text) from public,anon,authenticated;
grant execute on function public.normalize_tv_show(text) to service_role;
create or replace function public.save_tv_show(p_id text,p_name text,p_description text,p_aliases text[],p_start time,p_minutes integer,p_schedule text,p_archived boolean,p_actor uuid,p_version timestamptz)
returns public.tv_show_catalog language plpgsql security invoker set search_path='' as $fn$
declare s public.tv_show_catalog; v_aliases text[]; v_name text;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.';end if;
 lock table public.tv_show_catalog in share row exclusive mode;
 select * into s from public.tv_show_catalog where id=p_id;
 if (s.id is null and p_version is not null) or (s.id is not null and (p_version is null or p_version<>s.updated_at)) then raise exception using errcode='23514',message='Catalogue modifié. Actualisez avant d’enregistrer.';end if;
 v_name:=trim(p_name);
 if public.normalize_tv_show(v_name)='' or p_aliases is null or exists(select 1 from unnest(p_aliases) a where a is null or length(trim(a)) not between 1 and 120 or public.normalize_tv_show(a)='') then raise exception using errcode='23514',message='Nom ou alias invalide.';end if;
 -- Preserve previous names and aliases so old conductors still resolve.
 select coalesce(array_agg(a order by a),'{}') into v_aliases from (select distinct trim(a) a from unnest(coalesce(s.aliases,'{}')||p_aliases||case when s.id is not null and s.name<>v_name then array[s.name] else array[]::text[] end) a where a is not null and public.normalize_tv_show(a)<>public.normalize_tv_show(v_name)) x;
 if exists(select 1 from public.tv_show_catalog c cross join lateral unnest(array[c.name]||c.aliases) a where c.id<>p_id and public.normalize_tv_show(a) in (select public.normalize_tv_show(b) from unnest(array[v_name]||v_aliases) b)) then raise exception using errcode='23505',message='Ce nom ou alias désigne déjà une autre émission.';end if;
 insert into public.tv_show_catalog(id,name,description,aliases,start_time,minutes,schedule,archived,updated_by) values(p_id,v_name,trim(p_description),v_aliases,p_start,p_minutes,p_schedule,p_archived,p_actor)
 on conflict(id) do update set name=excluded.name,description=excluded.description,aliases=excluded.aliases,start_time=excluded.start_time,minutes=excluded.minutes,schedule=excluded.schedule,archived=excluded.archived,updated_at=clock_timestamp(),updated_by=p_actor returning * into s;
 return s;
end $fn$;
revoke all on function public.save_tv_show(text,text,text,text[],time,integer,text,boolean,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.save_tv_show(text,text,text,text[],time,integer,text,boolean,uuid,timestamptz) to service_role;
create table if not exists public.staff_registration_requests(
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(trim(name)) between 2 and 120),
 email text not null check(length(email)<=320 and email=lower(trim(email))),
 phone text not null default '' check(length(phone)<=40),
 requested_role text not null check(requested_role in ('directeur_information','president_directeur_general','redacteur_en_chef','chef_edition','journaliste','correspondant','realisateur','community_manager','presentateur','maquilleuse','regie_son_image','secretariat','juriste','documentaliste','pole_innovation_tech')),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_at timestamptz,
 reviewed_by uuid references public.profiles(id) on delete set null,
 member_id uuid references public.membres(id) on delete set null
);
create unique index if not exists staff_registration_pending_email_idx on public.staff_registration_requests(email) where status='pending';
create index if not exists staff_registration_status_idx on public.staff_registration_requests(status,submitted_at desc);
alter table public.staff_registration_requests enable row level security;
revoke all on public.staff_registration_requests from public,anon,authenticated;
grant select,insert,update on public.staff_registration_requests to service_role;
create or replace function public.submit_staff_registration(p_name text,p_email text,p_phone text,p_role text)
returns text language plpgsql security invoker set search_path='' as $fn$
begin
 perform pg_advisory_xact_lock(hashtextextended('tvplus-staff-registration',0));
 if exists(select 1 from public.staff_registration_requests where email=lower(trim(p_email)) and submitted_at>now()-interval '24 hours') then return 'received';end if;
 if (select count(*) from public.staff_registration_requests where submitted_at>now()-interval '1 hour')>=25 then return 'rate';end if;
 insert into public.staff_registration_requests(name,email,phone,requested_role) values(trim(p_name),lower(trim(p_email)),trim(p_phone),p_role) on conflict do nothing;
 return 'received';
end $fn$;
revoke all on function public.submit_staff_registration(text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_staff_registration(text,text,text,text) to service_role;
create or replace function public.review_staff_registration(p_id uuid,p_actor uuid,p_approve boolean,p_role text)
returns public.staff_registration_requests language plpgsql security invoker set search_path='' as $fn$
declare r public.staff_registration_requests; m uuid; matches int;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.';end if;
 select * into r from public.staff_registration_requests where id=p_id for update;
 if not found or r.status<>'pending' then raise exception using errcode='23514',message='Demande déjà traitée ou introuvable.';end if;
 if p_approve then
  select count(*) into matches from public.membres where lower(trim(email))=r.email;
  if matches>1 then raise exception using errcode='23514',message='Plusieurs fiches correspondent. Corrigez l’annuaire avant validation.';end if;
  select id into m from public.membres where lower(trim(email))=r.email limit 1;
  if m is null then
    if p_role is null then raise exception using errcode='23514',message='Fonction métier obligatoire.';end if;
    insert into public.membres(nom,email,telephone,role,statut,fonctions_metier) values(r.name,r.email,r.phone,p_role,'actif',array[p_role]) returning id into m;
  end if;
 end if;
 update public.staff_registration_requests set status=case when p_approve then 'approved' else 'rejected' end,reviewed_at=now(),reviewed_by=p_actor,member_id=m where id=r.id returning * into r;
 return r;
end $fn$;
revoke all on function public.review_staff_registration(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.review_staff_registration(uuid,uuid,boolean,text) to service_role;

-- A retired programme remains in historical editions but cannot create new dated editions.
create or replace function public.prevent_archived_show_edition() returns trigger language plpgsql security invoker set search_path='' as $fn$
declare retired boolean;
begin
 if new.show_id is null or new.show_id='custom' then return new;end if;
 if tg_op='UPDATE' and new.show_id is not distinct from old.show_id then return new;end if;
 select archived into retired from public.tv_show_catalog where id=new.show_id for share;
 if retired is true then raise exception using errcode='23514',message='Cette émission est archivée.';end if;
 return new;
end $fn$;
revoke all on function public.prevent_archived_show_edition() from public,anon,authenticated;
grant execute on function public.prevent_archived_show_edition() to service_role;
drop trigger if exists prevent_archived_show_edition on public.production_conductors;
create trigger prevent_archived_show_edition before insert or update of show_id on public.production_conductors for each row execute function public.prevent_archived_show_edition();
