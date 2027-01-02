-- RH phase 1 : services, dossiers, rémunération confidentielle, habilitations et historique.
-- Aucune table ni ligne existante n’est modifiée ou supprimée. Les reprises lisent les contrats déjà enregistrés.
begin;

create table public.hr_departments(
 id uuid primary key default gen_random_uuid(),
 key text not null unique check(key ~ '^[a-z0-9_]{2,40}$'),
 name text not null unique check(char_length(trim(name)) between 2 and 80),
 head_member_id uuid references public.membres(id) on delete restrict,
 active boolean not null default true,
 created_at timestamptz not null default now()
);
-- Complète public.membres (nom, fonction, matricule, coordonnées), sans recopier ces informations.
create table public.hr_profiles(
 member_id uuid primary key references public.membres(id) on delete restrict,
 department_id uuid references public.hr_departments(id) on delete restrict,
 manager_id uuid references public.membres(id) on delete restrict,
 hired_on date,
 objectives text not null default '' check(char_length(objectives)<=3000),
 revision integer not null default 1 check(revision>0),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_at timestamptz not null default now(),
 check(manager_id is null or manager_id<>member_id)
);
create index hr_profiles_department on public.hr_profiles(department_id);
create index hr_profiles_manager on public.hr_profiles(manager_id);
-- Un montant par date d’effet : l’historique se conserve, rien n’est écrasé. FCFA entiers.
create table public.hr_compensation(
 id uuid primary key default gen_random_uuid(),
 member_id uuid not null references public.membres(id) on delete restrict,
 effective_from date not null,
 base_salary bigint not null check(base_salary between 0 and 1000000000),
 allowances bigint not null default 0 check(allowances between 0 and 1000000000),
 reason text not null check(char_length(trim(reason)) between 3 and 500),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(member_id,effective_from)
);
-- Accès aux salaires : accordé nommément par la direction générale, jamais déduit d’une fonction.
create table public.hr_salary_access(
 account_id uuid primary key references public.profiles(id) on delete cascade,
 granted_by uuid references public.profiles(id) on delete set null,
 granted_at timestamptz not null default now()
);
create table public.hr_audit(
 id uuid primary key default gen_random_uuid(),
 actor_id uuid references public.profiles(id) on delete set null,
 member_id uuid references public.membres(id) on delete restrict,
 entity text not null, action text not null,
 before jsonb, after jsonb,
 created_at timestamptz not null default now()
);
create index hr_audit_member on public.hr_audit(member_id,created_at desc);

-- Historique en ajout seul. La mise à null d’un compte supprimé reste permise.
create function public.hr_audit_immutable() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' and new.actor_id is null and (to_jsonb(new)-'actor_id')=(to_jsonb(old)-'actor_id') then return new; end if;
 raise exception using errcode='42501',message='L’historique RH ne peut pas être modifié.';
end $$;
create trigger hr_audit_immutable before update or delete on public.hr_audit for each row execute function public.hr_audit_immutable();

do $$ declare t text; begin
 foreach t in array array['hr_departments','hr_profiles','hr_compensation','hr_salary_access','hr_audit'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('revoke all on public.%I from public,anon,authenticated,service_role',t);
 end loop;
 -- Les écrans ouverts se rafraîchissent après une modification.
 foreach t in array array['hr_departments','hr_profiles','hr_compensation','hr_salary_access'] loop
  execute format('create trigger tv_pilot_sync_changed after insert or update or delete or truncate on public.%I for each statement execute function public.tv_pilot_touch_revision()',t);
 end loop;
end $$;
grant select,insert,update on public.hr_departments,public.hr_profiles to service_role;
grant select,insert on public.hr_compensation,public.hr_audit to service_role;
grant select,insert,delete on public.hr_salary_access to service_role;

-- Fonction effective d’un compte : même ordre de priorité que lib/pilot-access.js.
create function public.hr_role(p_actor uuid) returns text language sql stable security invoker set search_path='' as $$
 select case
  when 'president_directeur_general'=any(j.jobs) then 'pdg'
  when p.role='admin' then 'admin'
  when p.role='rh' or 'responsable_rh'=any(j.jobs) then 'rh'
  when 'secretariat'=any(j.jobs) then 'secretariat'
  when exists(select 1 from public.tv_pilot_access a where a.account_id=p.id and a.business_role='finance') then 'finance'
  when exists(select 1 from public.tv_pilot_access a where a.account_id=p.id and a.business_role='commercial') then 'commercial'
  when j.jobs && array['redacteur_en_chef','responsable_production','chef_service_web'] then 'manager'
  when exists(select 1 from public.staff_account_links l join public.hr_departments d on d.head_member_id=l.member_id and d.active where l.account_id=p.id) then 'manager'
  when exists(select 1 from public.staff_account_links l join public.membres m on m.id=l.member_id and m.statut<>'inactif' where l.account_id=p.id) then 'employee'
 end
 from public.profiles p cross join lateral (select coalesce(p.role_metiers,'{}'::text[])||array_remove(array[p.role_metier],null) as jobs) j
 where p.id=p_actor and p.role<>'en_attente'
$$;
-- Règle unique des droits : read, write, salary_read, salary_write.
create function public.hr_can(p_actor uuid,p_cap text,p_member uuid) returns boolean language plpgsql stable security invoker set search_path='' as $$
declare r text:=public.hr_role(p_actor); own uuid; granted boolean;
begin
 if r is null or p_member is null or p_cap not in ('read','write','salary_read','salary_write') then return false; end if;
 if r='pdg' then return true; end if;
 select l.member_id into own from public.staff_account_links l join public.membres m on m.id=l.member_id and m.statut<>'inactif' where l.account_id=p_actor;
 if p_cap in ('read','salary_read') and own=p_member then return true; end if;
 if p_cap in ('salary_read','salary_write') then
  select exists(select 1 from public.hr_salary_access s where s.account_id=p_actor) into granted;
  if not granted then return false; end if;
  -- Nul ne fixe sa propre rémunération, hors direction générale.
  if p_cap='salary_write' then return r='rh' and own is distinct from p_member; end if;
  return r in ('rh','finance');
 end if;
 if p_cap='write' then return r='rh'; end if;
 if r in ('rh','finance') then return true; end if;
 return r='manager' and exists(
  select 1 from public.hr_profiles h left join public.hr_departments d on d.id=h.department_id
  where h.member_id=p_member and (h.manager_id=own or d.head_member_id=own or d.key=any(
   select case job when 'redacteur_en_chef' then 'redaction' when 'responsable_production' then 'production' when 'chef_service_web' then 'web' end
   from public.profiles p,unnest(coalesce(p.role_metiers,'{}'::text[])||array_remove(array[p.role_metier],null)) job where p.id=p_actor)));
end $$;

-- Lecture filtrée dans la base : sans droit, la clé « salary » n’existe pas dans la réponse.
create function public.hr_staff(p_actor uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare r text:=public.hr_role(p_actor); d date:=(now() at time zone 'Africa/Libreville')::date; out jsonb;
begin
 if r is null then raise exception using errcode='42501',message='Accès RH non autorisé.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'department',h.department_id,'manager',h.manager_id,'hired_on',h.hired_on,'objectives',coalesce(h.objectives,''),'revision',coalesce(h.revision,0),
   'can_write',public.hr_can(p_actor,'write',m.id))
  ||case when public.hr_can(p_actor,'salary_read',m.id) then jsonb_build_object('can_salary_write',public.hr_can(p_actor,'salary_write',m.id),'salary',(
    select jsonb_build_object('base',c.base_salary,'allowances',c.allowances,'from',c.effective_from) from public.hr_compensation c where c.member_id=m.id and c.effective_from<=d order by c.effective_from desc limit 1),
    'salary_history',(select coalesce(jsonb_agg(jsonb_build_object('base',c.base_salary,'allowances',c.allowances,'from',c.effective_from,'reason',c.reason) order by c.effective_from desc),'[]') from public.hr_compensation c where c.member_id=m.id)) else '{}'::jsonb end order by m.nom),'[]')
  into out from public.membres m left join public.hr_profiles h on h.member_id=m.id where public.hr_can(p_actor,'read',m.id);
 return jsonb_build_object('role',r,'staff',out,
  'departments',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'key',x.key,'name',x.name,'head',x.head_member_id) order by x.name),'[]') from public.hr_departments x where x.active));
end $$;

create function public.hr_save_profile(p_actor uuid,p_member uuid,p_revision integer,p_department uuid,p_manager uuid,p_hired_on date,p_objectives text)
returns integer language plpgsql security invoker set search_path='' as $$
declare old public.hr_profiles; rev integer; up uuid:=p_manager; hops integer:=0;
begin
 if not public.hr_can(p_actor,'write',p_member) then raise exception using errcode='42501',message='Modification du dossier non autorisée.'; end if;
 -- Un seul changement de hiérarchie à la fois : deux écritures simultanées ne peuvent pas créer une boucle.
 perform pg_advisory_xact_lock(hashtextextended('tvplus-hr-hierarchy',0));
 perform 1 from public.membres where id=p_member for update;
 if not found then raise exception using errcode='23514',message='Collaborateur introuvable.'; end if;
 if p_department is not null and not exists(select 1 from public.hr_departments where id=p_department and active) then raise exception using errcode='23514',message='Service introuvable.'; end if;
 if p_manager is not null and not exists(select 1 from public.membres where id=p_manager and statut<>'inactif') then raise exception using errcode='23514',message='Responsable introuvable ou inactif.'; end if;
 while up is not null loop
  hops:=hops+1;
  if up=p_member or hops>50 then raise exception using errcode='23514',message='Ce responsable dépend déjà de ce collaborateur.'; end if;
  select manager_id into up from public.hr_profiles where member_id=up;
 end loop;
 select * into old from public.hr_profiles where member_id=p_member for update;
 if coalesce(old.revision,0)<>p_revision then raise exception using errcode='40001',message='Dossier modifié entre-temps. Actualisez.'; end if;
 insert into public.hr_profiles as h(member_id,department_id,manager_id,hired_on,objectives,updated_by) values(p_member,p_department,p_manager,p_hired_on,trim(coalesce(p_objectives,'')),p_actor)
 on conflict(member_id) do update set department_id=excluded.department_id,manager_id=excluded.manager_id,hired_on=excluded.hired_on,objectives=excluded.objectives,updated_by=p_actor,updated_at=now(),revision=h.revision+1
 returning revision into rev;
 insert into public.hr_audit(actor_id,member_id,entity,action,before,after)
  select p_actor,p_member,'profile',case when old.member_id is null then 'create' else 'update' end,case when old.member_id is null then null else to_jsonb(old) end,to_jsonb(h) from public.hr_profiles h where member_id=p_member;
 return rev;
end $$;

-- Le montant n’est écrit que dans hr_compensation ; l’historique général signale seulement le changement.
create function public.hr_set_salary(p_actor uuid,p_member uuid,p_from date,p_base bigint,p_allowances bigint,p_reason text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v uuid;
begin
 if not public.hr_can(p_actor,'salary_write',p_member) then raise exception using errcode='42501',message='Modification du salaire non autorisée.'; end if;
 insert into public.hr_compensation(member_id,effective_from,base_salary,allowances,reason,created_by) values(p_member,p_from,p_base,p_allowances,trim(p_reason),p_actor) returning id into v;
 insert into public.hr_audit(actor_id,member_id,entity,action,after) values(p_actor,p_member,'compensation','create',jsonb_build_object('record',v,'effective_from',p_from,'reason',trim(p_reason)));
 return v;
end $$;

create function public.hr_grant_salary_access(p_actor uuid,p_account uuid,p_enable boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if public.hr_role(p_actor) is distinct from 'pdg' then raise exception using errcode='42501',message='Habilitation réservée à la direction générale.'; end if;
 if p_enable is null then raise exception using errcode='23514',message='Choix manquant.'; end if;
 if p_enable then
  if public.hr_role(p_account) is null or public.hr_role(p_account) not in ('rh','finance') then raise exception using errcode='23514',message='Seuls les RH et la comptabilité peuvent recevoir cet accès.'; end if;
  insert into public.hr_salary_access(account_id,granted_by) values(p_account,p_actor) on conflict do nothing;
 else delete from public.hr_salary_access where account_id=p_account; end if;
 insert into public.hr_audit(actor_id,entity,action,after) values(p_actor,'salary_access',case when p_enable then 'grant' else 'revoke' end,jsonb_build_object('account',p_account));
end $$;
create function public.hr_salary_accounts(p_actor uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if public.hr_role(p_actor) is distinct from 'pdg' then raise exception using errcode='42501',message='Réservé à la direction générale.'; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.nom,'role',public.hr_role(p.id),'enabled',exists(select 1 from public.hr_salary_access s where s.account_id=p.id)) order by p.nom),'[]') from public.profiles p where public.hr_role(p.id) in ('rh','finance'));
end $$;

revoke all on function public.hr_audit_immutable(),public.hr_role(uuid),public.hr_can(uuid,text,uuid),public.hr_staff(uuid),public.hr_save_profile(uuid,uuid,integer,uuid,uuid,date,text),public.hr_set_salary(uuid,uuid,date,bigint,bigint,text),public.hr_grant_salary_access(uuid,uuid,boolean),public.hr_salary_accounts(uuid) from public,anon,authenticated;
grant execute on function public.hr_role(uuid),public.hr_can(uuid,text,uuid),public.hr_staff(uuid),public.hr_save_profile(uuid,uuid,integer,uuid,uuid,date,text),public.hr_set_salary(uuid,uuid,date,bigint,bigint,text),public.hr_grant_salary_access(uuid,uuid,boolean),public.hr_salary_accounts(uuid) to service_role;

-- Reprise de l’existant.
insert into public.hr_departments(key,name) values('direction','Direction'),('redaction','Rédaction'),('production','Production / régie'),('web','Web & digital'),('support','Administration');
with valid as (
 select r.employee_id,r.data,r.created_at,(r.data->>'start')::date as starts from public.tv_pilot_records r
 where r.kind='hrcontracts' and r.employee_id is not null and r.data->>'start' ~ '^\d{4}-\d{2}-\d{2}$'
)
insert into public.hr_profiles(member_id,department_id,hired_on)
select m.id,d.id,(select min(v.starts) from valid v where v.employee_id=m.id and v.data->>'type'<>'Avenant' and v.data->>'status' not in ('Brouillon','À signer'))
from public.membres m left join public.hr_departments d on d.key=case
 when m.role in ('president_directeur_general','directeur_information') then 'direction'
 when m.role in ('redacteur_en_chef','chef_edition','journaliste','correspondant','presentateur') then 'redaction'
 when m.role in ('responsable_production','realisateur','monteur','regie_son_image','maquilleuse') then 'production'
 when m.role in ('chef_service_web','redacteur_web','community_manager') then 'web'
 else 'support' end;
insert into public.hr_compensation(member_id,effective_from,base_salary,reason)
select distinct on (r.employee_id,(r.data->>'start')::date) r.employee_id,(r.data->>'start')::date,(r.data->>'gross')::bigint,'Reprise du contrat enregistré'
from public.tv_pilot_records r
where r.kind='hrcontracts' and r.employee_id is not null and r.data->>'status' in ('Actif','À renouveler')
 and r.data->>'start' ~ '^\d{4}-\d{2}-\d{2}$' and r.data->>'gross' ~ '^[1-9]\d{0,8}$'
order by r.employee_id,(r.data->>'start')::date,r.created_at desc;
insert into public.hr_audit(entity,action,after) values('migration','create',jsonb_build_object('source','hrcontracts','profiles',(select count(*) from public.hr_profiles),'compensation',(select count(*) from public.hr_compensation)));
commit;
