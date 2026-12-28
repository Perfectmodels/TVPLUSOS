begin;
-- Extend existing constraints, no deletion or reassignment of existing accounts.
do $$
declare r record; def text;
begin
 for r in select conrelid::regclass as tab,conname,pg_get_constraintdef(oid) as def
 from pg_constraint where connamespace='public'::regnamespace and conname in
 ('profiles_role_metier_check','profiles_role_metiers_check','membres_role_check','membres_fonctions_metier_check','workspace_items_role_key_check','staff_registration_requests_requested_role_check','custom_role_templates_business_roles_check')
 loop
   def:=replace(r.def,'''pole_innovation_tech''::text','''pole_innovation_tech''::text, ''responsable_production''::text, ''chef_service_web''::text, ''redacteur_web''::text, ''responsable_rh''::text');
   if position('''monteur''::text' in def)=0 then def:=replace(def,'''realisateur''::text','''realisateur''::text, ''monteur''::text'); end if;
   def:=replace(def,'cardinality(business_roles) <= 15','cardinality(business_roles) <= 20');
   execute format('alter table %s drop constraint %I, add constraint %I %s',r.tab,r.conname,r.conname,def);
 end loop;
end $$;
-- State and technical access are recorded separately. profiles.role is the legacy RLS projection.
alter table public.tv_account_controls add column if not exists account_enabled boolean;
alter table public.tv_account_controls add column if not exists technical_admin boolean;
insert into public.tv_account_controls(account_id,account_enabled,technical_admin)
select id,role<>'en_attente',role='admin' from public.profiles
on conflict(account_id) do update set account_enabled=excluded.account_enabled,technical_admin=coalesce(tv_account_controls.technical_admin,excluded.technical_admin);
-- Preserve existing RH access and map to its new business function, if any.
update public.profiles set role_metier=coalesce(role_metier,'responsable_rh'),role_metiers=array_append(role_metiers,'responsable_rh')
where role='rh' and not 'responsable_rh'=any(role_metiers);
create or replace function public.tv_sync_account_v2(uid uuid,actor uuid,mail text,full_name text,enabled boolean,technical_admin boolean,jobs text[],must_change boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare level_key text; mid uuid; old_level text;
begin
  if enabled is null or technical_admin is null or jobs is null then raise exception 'Paramètres incomplets'; end if;
  if not exists(select 1 from public.profiles where id=actor and role='admin') or actor=uid then raise exception 'Action interdite'; end if;
  if cardinality(jobs)>20 or (not technical_admin and cardinality(jobs)=0) then raise exception 'Fonctions invalides'; end if;
  level_key:=case when not enabled then 'en_attente' when technical_admin then 'admin' when 'responsable_rh'=any(jobs) then 'rh' else 'pointeur' end;
  perform pg_advisory_xact_lock(hashtext('tv_account_admin_transition'));
  select role into old_level from public.profiles where id=uid for update;
  if old_level='admin' and level_key<>'admin' and (select count(*) from public.profiles where role='admin')<=1 then raise exception 'Dernier administrateur actif'; end if;
  mid:=public.tv_sync_account(uid,actor,mail,full_name,level_key,jobs,must_change);
  insert into public.tv_account_controls(account_id,account_enabled,technical_admin)
  values(uid,enabled,technical_admin) on conflict(account_id) do update
  set account_enabled=excluded.account_enabled,technical_admin=excluded.technical_admin;
  return mid;
end $$;
revoke all on function public.tv_sync_account_v2(uuid,uuid,text,text,boolean,boolean,text[],boolean) from public,anon,authenticated;
grant execute on function public.tv_sync_account_v2(uuid,uuid,text,text,boolean,boolean,text[],boolean) to service_role;
commit;
