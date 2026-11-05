-- RLS policies need a SECURITY DEFINER role lookup to avoid recursive reads of profiles.
-- Keep that helper outside the schemas exposed by Supabase's REST API.
create schema if not exists tvplus_private;
revoke all on schema tvplus_private from public, anon, authenticated;
grant usage on schema tvplus_private to authenticated, service_role;

create or replace function tvplus_private.role_courant()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select profile.role
  from public.profiles as profile
  where profile.id = auth.uid()
$$;

revoke all on function tvplus_private.role_courant() from public, anon;
grant execute on function tvplus_private.role_courant() to authenticated, service_role;

-- Rebind every RLS policy that used the public helper before removing its REST endpoint.
drop policy if exists "profiles_lecture_admin" on public.profiles;
create policy "profiles_lecture_admin" on public.profiles
  for select to authenticated
  using (tvplus_private.role_courant() = 'admin');

drop policy if exists "membres_lecture" on public.membres;
create policy "membres_lecture" on public.membres
  for select to authenticated
  using (tvplus_private.role_courant() in ('admin', 'rh', 'pointeur'));

drop policy if exists "membres_ecriture" on public.membres;
create policy "membres_ecriture" on public.membres
  for all to authenticated
  using (tvplus_private.role_courant() in ('admin', 'rh'))
  with check (tvplus_private.role_courant() in ('admin', 'rh'));

drop policy if exists "pointages_lecture" on public.pointages;
create policy "pointages_lecture" on public.pointages
  for select to authenticated
  using (tvplus_private.role_courant() in ('admin', 'rh', 'pointeur'));

drop policy if exists "pointages_ecriture" on public.pointages;
create policy "pointages_ecriture" on public.pointages
  for insert to authenticated
  with check (tvplus_private.role_courant() in ('admin', 'rh', 'pointeur'));

drop policy if exists "pointages_modification" on public.pointages;
create policy "pointages_modification" on public.pointages
  for update to authenticated
  using (tvplus_private.role_courant() in ('admin', 'rh', 'pointeur'))
  with check (tvplus_private.role_courant() in ('admin', 'rh', 'pointeur'));

drop policy if exists "pointages_suppression" on public.pointages;
create policy "pointages_suppression" on public.pointages
  for delete to authenticated
  using (tvplus_private.role_courant() in ('admin', 'rh'));

drop function if exists public.role_courant();

-- Trigger functions execute through their triggers; callers do not need direct EXECUTE grants.
-- This also catches project- or dashboard-created SECURITY DEFINER helpers such as rls_auto_enable().
alter default privileges in schema public
  revoke execute on functions from public;

do $$
declare
  function_signature text;
begin
  for function_signature in
    select procedure.oid::regprocedure::text
    from pg_proc as procedure
    join pg_namespace as namespace on namespace.oid = procedure.pronamespace
    where namespace.nspname = 'public'
      and procedure.prokind = 'f'
      and procedure.prosecdef
  loop
    execute format(
      'revoke execute on function %s from public, anon, authenticated',
      function_signature
    );
  end loop;
end
$$;
