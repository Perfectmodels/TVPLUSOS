create table if not exists public.editorial_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 180),
  source_type text not null check (source_type in (
    'personne', 'institution', 'agence', 'media', 'site', 'reseau_social',
    'document', 'communique', 'correspondant', 'temoin', 'confidentielle', 'technique'
  )),
  url text not null default '' check (char_length(url) <= 2048),
  country text not null default '' check (char_length(country) <= 100),
  reliability text not null default 'inconnue' check (reliability in (
    'inconnue', 'faible', 'moyenne', 'bonne', 'elevee', 'officielle'
  )),
  confidential boolean not null default false,
  alias text not null default '' check (char_length(alias) <= 180),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (not confidential or alias <> '')
);

create index if not exists editorial_sources_active_idx
  on public.editorial_sources (name)
  where archived_at is null;

create table if not exists public.editorial_watch_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  content text not null default '' check (char_length(content) <= 12000),
  summary text not null default '' check (char_length(summary) <= 2000),
  source_url text not null default '' check (char_length(source_url) <= 2048),
  country text not null default '' check (char_length(country) <= 100),
  urgency text not null default 'normale' check (urgency in ('faible', 'normale', 'importante', 'urgente')),
  reliability text not null default 'inconnue' check (reliability in (
    'inconnue', 'faible', 'moyenne', 'bonne', 'elevee', 'officielle'
  )),
  status text not null default 'nouveau' check (status in (
    'nouveau', 'a_examiner', 'en_verification', 'retenu', 'rejete', 'fusionne', 'transforme', 'archive'
  )),
  detected_at timestamptz not null default now(),
  assigned_to uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists editorial_watch_items_status_idx
  on public.editorial_watch_items (status, urgency, detected_at desc)
  where archived_at is null;

create table if not exists public.editorial_watch_sources (
  watch_item_id uuid not null references public.editorial_watch_items (id) on delete cascade,
  source_id uuid not null references public.editorial_sources (id) on delete restrict,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  primary key (watch_item_id, source_id)
);

create index if not exists editorial_watch_sources_source_idx
  on public.editorial_watch_sources (source_id, watch_item_id);

create table if not exists public.editorial_verifications (
  id uuid primary key default gen_random_uuid(),
  watch_item_id uuid not null references public.editorial_watch_items (id) on delete cascade,
  method text not null check (char_length(method) between 1 and 100),
  outcome text not null check (outcome in ('partielle', 'confirmee', 'contradictoire', 'fausse', 'non_verifiable')),
  notes text not null default '' check (char_length(notes) <= 4000),
  evidence_url text not null default '' check (char_length(evidence_url) <= 2048),
  verified_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists editorial_verifications_item_idx
  on public.editorial_verifications (watch_item_id, created_at desc);

create table if not exists public.editorial_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 4000),
  country text not null default '' check (char_length(country) <= 100),
  location text not null default '' check (char_length(location) <= 180),
  priority text not null default 'normale' check (priority in ('normale', 'importante', 'urgente', 'critique')),
  status text not null default 'a_valider' check (status in (
    'brouillon', 'a_valider', 'valide', 'actif', 'en_suivi', 'suspendu', 'cloture', 'archive'
  )),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists editorial_events_status_idx
  on public.editorial_events (status, priority, created_at desc)
  where archived_at is null;

create table if not exists public.editorial_event_watch_items (
  event_id uuid not null references public.editorial_events (id) on delete cascade,
  watch_item_id uuid not null references public.editorial_watch_items (id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (event_id, watch_item_id),
  unique (watch_item_id)
);

create table if not exists public.editorial_activity (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  entity_type text not null check (entity_type in ('source', 'watch_item', 'verification', 'event')),
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'verify', 'convert', 'archive')),
  summary text not null check (char_length(summary) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists editorial_activity_entity_idx
  on public.editorial_activity (entity_type, entity_id, created_at desc);

create or replace function public.set_editorial_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists editorial_sources_updated_at on public.editorial_sources;
create trigger editorial_sources_updated_at
  before update on public.editorial_sources
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_watch_items_updated_at on public.editorial_watch_items;
create trigger editorial_watch_items_updated_at
  before update on public.editorial_watch_items
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_events_updated_at on public.editorial_events;
create trigger editorial_events_updated_at
  before update on public.editorial_events
  for each row execute function public.set_editorial_updated_at();

alter table public.editorial_sources enable row level security;
alter table public.editorial_watch_items enable row level security;
alter table public.editorial_watch_sources enable row level security;
alter table public.editorial_verifications enable row level security;
alter table public.editorial_events enable row level security;
alter table public.editorial_event_watch_items enable row level security;
alter table public.editorial_activity enable row level security;

revoke all on public.editorial_sources from anon, authenticated;
revoke all on public.editorial_watch_items from anon, authenticated;
revoke all on public.editorial_watch_sources from anon, authenticated;
revoke all on public.editorial_verifications from anon, authenticated;
revoke all on public.editorial_events from anon, authenticated;
revoke all on public.editorial_event_watch_items from anon, authenticated;
revoke all on public.editorial_activity from anon, authenticated;

grant all on public.editorial_sources to service_role;
grant all on public.editorial_watch_items to service_role;
grant all on public.editorial_watch_sources to service_role;
grant all on public.editorial_verifications to service_role;
grant all on public.editorial_events to service_role;
grant all on public.editorial_event_watch_items to service_role;
grant all on public.editorial_activity to service_role;

create or replace function public.create_editorial_event(
  p_title text,
  p_description text,
  p_country text,
  p_location text,
  p_priority text,
  p_watch_item_ids uuid[],
  p_actor uuid
)
returns public.editorial_events
language plpgsql
security definer
set search_path = public
as $$
declare
  created_event public.editorial_events;
  requested_count integer := coalesce(cardinality(p_watch_item_ids), 0);
  available_count integer;
begin
  if requested_count > 50 then
    raise exception using errcode = '23514', message = 'Un événement ne peut pas regrouper plus de 50 éléments de veille.';
  end if;
  if requested_count <> (
    select count(distinct requested.id)
    from unnest(coalesce(p_watch_item_ids, '{}'::uuid[])) as requested(id)
  ) then
    raise exception using errcode = '23514', message = 'La sélection contient des éléments en double.';
  end if;
  if requested_count > 0 then
    select count(*) into available_count
    from public.editorial_watch_items
    where id = any(p_watch_item_ids) and archived_at is null and status <> 'transforme';
    if available_count <> requested_count then
      raise exception using errcode = '23514', message = 'Un élément sélectionné est indisponible ou déjà transformé.';
    end if;
    if exists (
      select 1 from public.editorial_event_watch_items
      where watch_item_id = any(p_watch_item_ids)
    ) then
      raise exception using errcode = '23514', message = 'Un élément est déjà rattaché à un événement.';
    end if;
  end if;

  insert into public.editorial_events
    (title, description, country, location, priority, status, created_by, updated_by)
  values
    (p_title, p_description, p_country, p_location, p_priority, 'a_valider', p_actor, p_actor)
  returning * into created_event;

  if requested_count > 0 then
    insert into public.editorial_event_watch_items (event_id, watch_item_id)
    select created_event.id, requested.id
    from unnest(p_watch_item_ids) as requested(id);

    update public.editorial_watch_items
    set status = 'transforme', updated_by = p_actor
    where id = any(p_watch_item_ids);

    insert into public.editorial_activity (actor_id, entity_type, entity_id, action, summary)
    select p_actor, 'watch_item', requested.id, 'convert', 'Élément de veille rattaché à l’événement : ' || p_title
    from unnest(p_watch_item_ids) as requested(id);
  end if;

  insert into public.editorial_activity (actor_id, entity_type, entity_id, action, summary)
  values (p_actor, 'event', created_event.id, 'create', 'Création de l’événement : ' || p_title);

  return created_event;
end;
$$;

revoke all on function public.create_editorial_event(text, text, text, text, text, uuid[], uuid) from public, anon, authenticated;
grant execute on function public.create_editorial_event(text, text, text, text, text, uuid[], uuid) to service_role;
