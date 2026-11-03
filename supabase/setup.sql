create table if not exists public.membres (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  email text not null unique,
  telephone text not null default '',
  role text not null check (role in (
    'directeur_information',
    'redacteur_en_chef',
    'community_manager',
    'presentateur',
    'maquilleuse',
    'regie_son_image',
    'secretariat',
    'juriste',
    'pole_innovation_tech'
  )),
  statut text not null default 'actif' check (statut in ('actif', 'conge', 'inactif')),
  created_at timestamptz not null default now()
);

create table if not exists public.pointages (
  id uuid primary key default gen_random_uuid(),
  membre_id uuid not null references public.membres (id) on delete cascade,
  jour date not null default current_date,
  arrivee time,
  depart time,
  unique (membre_id, jour)
);

alter table public.membres enable row level security;
alter table public.pointages enable row level security;

drop policy if exists "membres_lecture" on public.membres;
drop policy if exists "membres_ecriture" on public.membres;
create policy "membres_lecture" on public.membres
  for select to authenticated using (true);
create policy "membres_ecriture" on public.membres
  for all to authenticated using (true) with check (true);

drop policy if exists "pointages_lecture" on public.pointages;
drop policy if exists "pointages_ecriture" on public.pointages;
drop policy if exists "pointages_modification" on public.pointages;
drop policy if exists "pointages_suppression" on public.pointages;
create policy "pointages_lecture" on public.pointages
  for select to authenticated using (true);
create policy "pointages_ecriture" on public.pointages
  for all to authenticated using (true) with check (true);

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'membres'
  ) then
    alter publication supabase_realtime add table public.membres;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'pointages'
  ) then
    alter publication supabase_realtime add table public.pointages;
  end if;
end
$$;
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
insert into public.membres (nom, email, telephone, role, statut) values
  ('Christian Obame', 'c.obame@tvplusafrique.ga', '+241 07 10 20 30', 'directeur_information', 'actif'),
  ('Sylvie Ndong Akoué', 's.ndong@tvplusafrique.ga', '+241 07 10 20 31', 'directeur_information', 'actif'),
  ('Jean-Marc Mbadinga', 'jm.mbadinga@tvplusafrique.ga', '+241 07 22 40 11', 'redacteur_en_chef', 'actif'),
  ('Estelle Moukagni', 'e.moukagni@tvplusafrique.ga', '+241 07 22 40 12', 'redacteur_en_chef', 'actif'),
  ('Patrick Eyi', 'p.eyi@tvplusafrique.ga', '+241 07 22 40 13', 'redacteur_en_chef', 'conge'),
  ('Brenda Ovono', 'b.ovono@tvplusafrique.ga', '+241 06 33 50 01', 'community_manager', 'actif'),
  ('Nelson Mintsa', 'n.mintsa@tvplusafrique.ga', '+241 06 33 50 02', 'community_manager', 'actif'),
  ('Patricia Tsiba', 'p.tsiba@tvplusafrique.ga', '+241 07 44 60 01', 'presentateur', 'actif'),
  ('Brice Makaya', 'b.makaya@tvplusafrique.ga', '+241 07 44 60 02', 'presentateur', 'actif'),
  ('Pascaline Nguema', 'p.nguema@tvplusafrique.ga', '+241 07 44 60 03', 'presentateur', 'inactif'),
  ('Ornella Mboumba', 'o.mboumba@tvplusafrique.ga', '+241 07 55 70 01', 'maquilleuse', 'actif'),
  ('Lydie Assoumou', 'l.assoumou@tvplusafrique.ga', '+241 07 55 70 02', 'maquilleuse', 'actif'),
  ('Yannick Bongo', 'y.bongo@tvplusafrique.ga', '+241 07 66 80 01', 'regie_son_image', 'actif'),
  ('Thierry Nze', 't.nze@tvplusafrique.ga', '+241 07 66 80 02', 'regie_son_image', 'actif'),
  ('Carine Mengue', 'c.mengue@tvplusafrique.ga', '+241 07 66 80 03', 'regie_son_image', 'actif'),
  ('Gisèle Ondo', 'g.ondo@tvplusafrique.ga', '+241 06 77 90 01', 'secretariat', 'actif'),
  ('Rachelle Mbeng', 'r.mbeng@tvplusafrique.ga', '+241 06 77 90 02', 'secretariat', 'actif'),
  ('Arnaud Kombila', 'a.kombila@tvplusafrique.ga', '+241 07 88 10 01', 'juriste', 'actif'),
  ('Solange Mouity', 's.mouity@tvplusafrique.ga', '+241 07 88 10 02', 'juriste', 'actif'),
  ('Dieudonné Ebang', 'd.ebang@tvplusafrique.ga', '+241 07 99 20 01', 'pole_innovation_tech', 'actif'),
  ('Aurélie Mve', 'a.mve@tvplusafrique.ga', '+241 07 99 20 02', 'pole_innovation_tech', 'actif'),
  ('Kevin Koumba', 'k.koumba@tvplusafrique.ga', '+241 07 99 20 03', 'pole_innovation_tech', 'conge')
on conflict (email) do nothing;
