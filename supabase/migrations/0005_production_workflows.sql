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
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (name, air_date)
);

create index if not exists production_conductors_air_date_idx
  on public.production_conductors (air_date desc)
  where archived_at is null;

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
