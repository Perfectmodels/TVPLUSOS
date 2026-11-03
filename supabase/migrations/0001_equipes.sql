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
