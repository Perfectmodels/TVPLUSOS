begin;
do $$
declare r record;
begin
 for r in select conrelid::regclass as tab,conname,pg_get_constraintdef(oid) as def from pg_constraint
 where conrelid in ('public.profiles'::regclass,'public.membres'::regclass,'public.workspace_items'::regclass)
 and conname in ('profiles_role_metier_check','profiles_role_metiers_check','membres_role_check','membres_fonctions_metier_check','workspace_items_role_key_check')
 loop
 if position('''realisateur''::text' in r.def)>0 then
 execute format('alter table %s drop constraint %I, add constraint %I %s',r.tab,r.conname,r.conname,replace(r.def,'''realisateur''::text','''realisateur''::text, ''monteur''::text'));
 end if;
 end loop;
end $$;
create table public.tv_account_controls(account_id uuid primary key references public.profiles(id) on delete cascade, force_change boolean not null default false, disconnect_at timestamptz);
alter table public.tv_account_controls enable row level security;
revoke all on public.tv_account_controls from public,anon,authenticated;
grant select,insert,update on public.tv_account_controls to service_role;
create schema if not exists tv_access_private;
revoke all on schema tv_access_private from public,anon,authenticated;
grant usage on schema tv_access_private to service_role;
create function tv_access_private.session_allowed(uid uuid,sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.sessions s left join public.tv_account_controls c on c.account_id=s.user_id where s.user_id=uid and s.id=sid and (c.disconnect_at is null or s.created_at>c.disconnect_at))
$$;
revoke all on function tv_access_private.session_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function tv_access_private.session_allowed(uuid,uuid) to service_role;
create function public.tv_access_state(uid uuid,sid uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('presented',(select jsonb_agg(c.id) from public.production_conductors c join public.profiles p on lower(trim(p.nom))=lower(trim(c.presenter_name)) where p.id=uid and trim(p.nom)<>'' and 'presentateur'=any(p.role_metiers) and not exists(select 1 from public.profiles d where d.id<>uid and lower(trim(d.nom))=lower(trim(p.nom)))), 'allowed',tv_access_private.session_allowed(uid,sid),'change',coalesce((select force_change from public.tv_account_controls where account_id=uid),false))
$$;
revoke all on function public.tv_access_state(uuid,uuid) from public,anon,authenticated;
grant execute on function public.tv_access_state(uuid,uuid) to service_role;
create function public.tv_sync_account(uid uuid,actor uuid,mail text,full_name text,level_key text,jobs text[],must_change boolean) returns uuid language plpgsql security invoker set search_path='' as $$
declare mid uuid;
begin
 if not exists(select 1 from public.profiles where id=actor and role='admin') or actor=uid then raise exception 'Action interdite';end if;
 update public.profiles set nom=full_name,role=level_key,role_metier=jobs[1],role_metiers=jobs,modified_by=actor where id=uid;
 if not found then raise exception 'Profil absent';end if;
 if level_key='en_attente' then
 insert into public.tv_account_controls(account_id,disconnect_at) values(uid,clock_timestamp()) on conflict(account_id) do update set disconnect_at=excluded.disconnect_at;
 end if;
 if must_change is not null then
 insert into public.tv_account_controls(account_id,force_change) values(uid,must_change) on conflict(account_id) do update set force_change=excluded.force_change;
 end if;
 select member_id into mid from public.staff_account_links where account_id=uid;
 if mid is null and jobs[1] is not null and must_change is not null then
 perform pg_advisory_xact_lock(hashtext(lower(trim(mail))));
 if (select count(*) from public.membres where lower(trim(email))=lower(trim(mail)))>1 then raise exception 'Doublon';end if;
 select id into mid from public.membres where lower(trim(email))=lower(trim(mail)) for update;
 if mid is null then
 insert into public.membres(nom,email,role,fonctions_metier) values(full_name,mail,jobs[1],jobs) returning id into mid;
 end if;
 insert into public.staff_account_links(member_id,account_id,linked_by) values(mid,uid,actor);
 end if;
 if mid is not null then
 update public.membres set nom=full_name,role=coalesce(jobs[1],role),fonctions_metier=case when jobs[1] is null then fonctions_metier else jobs end where id=mid;
 end if;
 return mid;
end $$;
revoke all on function public.tv_sync_account(uuid,uuid,text,text,text,text[],boolean) from public,anon,authenticated;
grant execute on function public.tv_sync_account(uuid,uuid,text,text,text,text[],boolean) to service_role;
create function tv_access_private.can_read_staff() returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.tv_account_controls c where c.account_id=auth.uid() and (c.force_change or (c.disconnect_at is not null and not tv_access_private.session_allowed(auth.uid(),(auth.jwt()->>'session_id')::uuid))));
$$;
revoke all on function tv_access_private.can_read_staff() from public,anon;
grant execute on function tv_access_private.can_read_staff() to authenticated;
create policy tv_session_check on public.membres as restrictive for all to authenticated using ((select tv_access_private.can_read_staff())) with check ((select tv_access_private.can_read_staff()));
create policy tv_session_check on public.pointages as restrictive for all to authenticated using ((select tv_access_private.can_read_staff())) with check ((select tv_access_private.can_read_staff()));
commit;
