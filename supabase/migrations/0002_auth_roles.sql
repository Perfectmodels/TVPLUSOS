create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nom text not null default '',
  role text not null default 'en_attente' check (role in ('admin', 'rh', 'pointeur', 'en_attente')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.role_courant()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nom)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'nom', new.email));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop policy if exists "profiles_lecture_propre" on public.profiles;
drop policy if exists "profiles_lecture_admin" on public.profiles;
drop policy if exists "profiles_modification_admin" on public.profiles;
create policy "profiles_lecture_propre" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_lecture_admin" on public.profiles
  for select to authenticated using (public.role_courant() = 'admin');
create policy "profiles_modification_admin" on public.profiles
  for update to authenticated
  using (public.role_courant() = 'admin') with check (public.role_courant() = 'admin');

drop policy if exists "membres_lecture" on public.membres;
drop policy if exists "membres_ecriture" on public.membres;
create policy "membres_lecture" on public.membres
  for select to authenticated
  using (public.role_courant() in ('admin', 'rh', 'pointeur'));
create policy "membres_ecriture" on public.membres
  for all to authenticated
  using (public.role_courant() in ('admin', 'rh'))
  with check (public.role_courant() in ('admin', 'rh'));

drop policy if exists "pointages_lecture" on public.pointages;
drop policy if exists "pointages_ecriture" on public.pointages;
drop policy if exists "pointages_modification" on public.pointages;
drop policy if exists "pointages_suppression" on public.pointages;
create policy "pointages_lecture" on public.pointages
  for select to authenticated
  using (public.role_courant() in ('admin', 'rh', 'pointeur'));
create policy "pointages_ecriture" on public.pointages
  for insert to authenticated
  with check (public.role_courant() in ('admin', 'rh', 'pointeur'));
create policy "pointages_modification" on public.pointages
  for update to authenticated
  using (public.role_courant() in ('admin', 'rh', 'pointeur'))
  with check (public.role_courant() in ('admin', 'rh', 'pointeur'));
create policy "pointages_suppression" on public.pointages
  for delete to authenticated
  using (public.role_courant() in ('admin', 'rh'));
