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

drop policy if exists "profiles_modification_admin" on public.profiles;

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
create policy "profiles_lecture_propre" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "profiles_lecture_admin" on public.profiles
  for select to authenticated using (public.role_courant() = 'admin');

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

alter table public.profiles
  add column if not exists role_metier text;

alter table public.profiles
  drop constraint if exists profiles_role_metier_check;

alter table public.profiles
  add constraint profiles_role_metier_check
  check (
    role_metier is null
    or role_metier in (
      'directeur_information',
      'redacteur_en_chef',
      'community_manager',
      'presentateur',
      'maquilleuse',
      'regie_son_image',
      'secretariat',
      'juriste',
      'pole_innovation_tech'
    )
  );

alter table public.profiles
  add column if not exists modified_by uuid references auth.users (id) on delete set null;

create table if not exists public.workspace_items (
  id uuid primary key default gen_random_uuid(),
  role_key text not null check (
    role_key in (
      'directeur_information',
      'redacteur_en_chef',
      'community_manager',
      'presentateur',
      'maquilleuse',
      'regie_son_image',
      'secretariat',
      'juriste',
      'pole_innovation_tech'
    )
  ),
  type text not null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'a_faire'
    check (status in ('a_faire', 'en_cours', 'bloque', 'termine')),
  due_at timestamptz,
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  assigned_to uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists workspace_items_role_created_idx
  on public.workspace_items (role_key, created_at desc)
  where archived_at is null;

create index if not exists workspace_items_role_due_idx
  on public.workspace_items (role_key, due_at)
  where archived_at is null;

alter table public.workspace_items enable row level security;

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  role_key text not null,
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'archive')),
  summary text not null,
  created_at timestamptz not null default now()
);

alter table public.activity_log enable row level security;

create or replace function public.serialize_admin_role_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(68423190514017);
  return null;
end;
$$;

drop trigger if exists profiles_serialize_admin_changes on public.profiles;
create trigger profiles_serialize_admin_changes
  before update of role or delete on public.profiles
  for each statement execute function public.serialize_admin_role_changes();

create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_count integer;
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    perform id from public.profiles where role = 'admin' for update;
    get diagnostics admin_count = row_count;
    if admin_count <= 1 then
      raise exception using
        errcode = '23514',
        message = 'Impossible de retirer le dernier administrateur.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_last_admin_change on public.profiles;
create trigger profiles_prevent_last_admin_change
  before update of role or delete on public.profiles
  for each row execute function public.prevent_last_admin_removal();

create or replace function public.audit_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
begin
  if tg_op = 'DELETE' then
    actor := old.modified_by;
    insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
    values (actor, 'administration', old.id, 'archive', 'Suppression d’un compte utilisateur');
    return old;
  end if;

  actor := new.modified_by;
  if actor is not null then
    insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
    values (actor, 'administration', new.id, 'update', 'Modification d’un compte utilisateur');
  end if;
  return new;
end;
$$;

drop trigger if exists profile_changes_audit on public.profiles;
create trigger profile_changes_audit
  after update of nom, role, role_metier or delete on public.profiles
  for each row execute function public.audit_profile_changes();

create or replace function public.audit_workspace_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  event_action text;
begin
  if tg_op = 'INSERT' then
    actor := new.created_by;
    event_action := 'create';
  else
    actor := new.updated_by;
    event_action := case
      when old.archived_at is null and new.archived_at is not null then 'archive'
      else 'update'
    end;
    new.updated_at := now();
  end if;

  insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
  values (
    actor,
    new.role_key,
    new.id,
    event_action,
    case event_action
      when 'create' then 'Création : ' || new.title
      when 'archive' then 'Archivage : ' || new.title
      else 'Modification : ' || new.title
    end
  );

  return new;
end;
$$;

drop trigger if exists workspace_item_audit on public.workspace_items;
create trigger workspace_item_audit
  before insert or update on public.workspace_items
  for each row execute function public.audit_workspace_item();

revoke all on public.workspace_items from anon, authenticated;
revoke all on public.activity_log from anon, authenticated;
grant all on public.workspace_items to service_role;
grant all on public.activity_log to service_role;

alter table public.profiles
  drop constraint if exists profiles_role_metier_check;
alter table public.profiles
  add constraint profiles_role_metier_check check (
    role_metier is null or role_metier in (
      'directeur_information',
      'redacteur_en_chef',
      'journaliste',
      'community_manager',
      'presentateur',
      'maquilleuse',
      'regie_son_image',
      'secretariat',
      'juriste',
      'pole_innovation_tech'
    )
  );

alter table public.membres
  drop constraint if exists membres_role_check;
alter table public.membres
  add constraint membres_role_check check (role in (
    'directeur_information',
    'redacteur_en_chef',
    'journaliste',
    'community_manager',
    'presentateur',
    'maquilleuse',
    'regie_son_image',
    'secretariat',
    'juriste',
    'pole_innovation_tech'
  ));

alter table public.workspace_items
  drop constraint if exists workspace_items_role_key_check;
alter table public.workspace_items
  add constraint workspace_items_role_key_check check (role_key in (
    'directeur_information',
    'redacteur_en_chef',
    'journaliste',
    'community_manager',
    'presentateur',
    'maquilleuse',
    'regie_son_image',
    'secretariat',
    'juriste',
    'pole_innovation_tech'
  ));

create table if not exists public.production_conductors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  air_date date not null,
  presenter_id uuid references public.profiles (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (name, air_date)
);

create index if not exists production_conductors_air_date_idx
  on public.production_conductors (air_date desc)
  where archived_at is null;
create index if not exists production_conductors_presenter_air_date_idx
  on public.production_conductors (presenter_id, air_date)
  where archived_at is null and presenter_id is not null;

create table if not exists public.production_subjects (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references public.production_conductors (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  angle text not null default '' check (char_length(angle) <= 1000),
  show_name text not null default '' check (char_length(show_name) <= 120),
  subject_type text not null check (
    subject_type in ('reportage', 'interview', 'duplex', 'chronique', 'lancement', 'plateau')
  ),
  jri_id uuid references public.profiles (id) on delete set null,
  workflow_state text not null default 'a_ecrire'
    check (workflow_state in ('a_ecrire', 'en_redaction', 'validation', 'livre', 'diffuse')),
  delivered_at timestamptz,
  broadcast_at timestamptz,
  duration_seconds integer not null default 180 check (duration_seconds between 0 and 86400),
  guest_names text[] not null default '{}',
  script text not null default '' check (char_length(script) <= 12000),
  studio_notes text not null default '' check (char_length(studio_notes) <= 4000),
  presenter_ready boolean not null default false,
  position integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists production_subjects_conductor_position_idx
  on public.production_subjects (conductor_id, position, created_at)
  where archived_at is null;
create index if not exists production_subjects_jri_idx
  on public.production_subjects (jri_id)
  where archived_at is null;

create table if not exists public.production_guests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) <= 320),
  phone text not null default '' check (char_length(phone) <= 40),
  show_name text not null default '' check (char_length(show_name) <= 120),
  air_date date not null,
  stage text not null default 'invite_sent'
    check (stage in (
      'invite_sent',
      'confirmed',
      'qr_issued',
      'en_route',
      'arrived',
      'makeup_1',
      'makeup_2',
      'ready',
      'on_stage',
      'finished'
    )),
  invited_by uuid references auth.users (id) on delete set null,
  confirmed_at timestamptz,
  qr_issued_at timestamptz,
  qr_version uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists production_guests_air_date_stage_idx
  on public.production_guests (air_date, stage)
  where archived_at is null;

create table if not exists public.production_guest_scans (
  id uuid primary key default gen_random_uuid(),
  guest_id uuid not null references public.production_guests (id) on delete cascade,
  station text not null check (station in ('accueil', 'maquillage', 'plateau')),
  scan_number integer not null check (scan_number in (1, 2)),
  from_stage text not null,
  to_stage text not null,
  scanned_by uuid references auth.users (id) on delete set null,
  scanned_at timestamptz not null default now(),
  unique (guest_id, station, scan_number)
);

create table if not exists public.production_alerts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  detail text not null default '' check (char_length(detail) <= 1000),
  severity text not null default 'attention'
    check (severity in ('attention', 'urgent')),
  status text not null default 'active' check (status in ('active', 'resolved')),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists production_alerts_active_idx
  on public.production_alerts (created_at desc)
  where status = 'active';

alter table public.production_conductors enable row level security;
alter table public.production_subjects enable row level security;
alter table public.production_guests enable row level security;
alter table public.production_guest_scans enable row level security;
alter table public.production_alerts enable row level security;

revoke all on public.production_conductors from anon, authenticated;
revoke all on public.production_subjects from anon, authenticated;
revoke all on public.production_guests from anon, authenticated;
revoke all on public.production_guest_scans from anon, authenticated;
revoke all on public.production_alerts from anon, authenticated;
grant all on public.production_conductors to service_role;
grant all on public.production_subjects to service_role;
grant all on public.production_guests to service_role;
grant all on public.production_guest_scans to service_role;
grant all on public.production_alerts to service_role;

create or replace function public.set_production_subject_delivery()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.workflow_state in ('livre', 'diffuse') and new.delivered_at is null then
    new.delivered_at := now();
  end if;
  if new.workflow_state = 'diffuse' and new.broadcast_at is null then
    new.broadcast_at := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists production_subject_delivery on public.production_subjects;
create trigger production_subject_delivery
  before insert or update on public.production_subjects
  for each row execute function public.set_production_subject_delivery();

create or replace function public.scan_production_guest(
  p_guest_id uuid,
  p_station text,
  p_actor uuid
)
returns public.production_guests
language plpgsql
security definer
set search_path = public
as $$
declare
  guest public.production_guests;
  previous_stage text;
  next_stage text;
  scan_number integer;
begin
  select * into guest
  from public.production_guests
  where id = p_guest_id and archived_at is null
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'Invité introuvable.';
  end if;
  previous_stage := guest.stage;

  if p_station = 'accueil' and guest.stage = 'en_route' then
    next_stage := 'arrived';
    scan_number := 1;
  elsif p_station = 'maquillage' and guest.stage = 'arrived' then
    next_stage := 'makeup_1';
    scan_number := 1;
  elsif p_station = 'maquillage' and guest.stage = 'makeup_1' then
    next_stage := 'makeup_2';
    scan_number := 2;
  elsif p_station = 'plateau' and guest.stage = 'ready' then
    next_stage := 'on_stage';
    scan_number := 1;
  else
    raise exception using
      errcode = '23514',
      message = 'Cette étape ne correspond pas au poste ou au statut actuel de l’invité.';
  end if;

  update public.production_guests
  set stage = next_stage, updated_at = now()
  where id = p_guest_id
  returning * into guest;

  insert into public.production_guest_scans
    (guest_id, station, scan_number, from_stage, to_stage, scanned_by)
  values
    (p_guest_id, p_station, scan_number, previous_stage, next_stage, p_actor);

  return guest;
end;
$$;

revoke all on function public.scan_production_guest(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.scan_production_guest(uuid, text, uuid) to service_role;
