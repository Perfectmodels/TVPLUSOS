create table if not exists public.editorial_publications (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.editorial_events (id) on delete set null,
  subject_id uuid references public.production_subjects (id) on delete set null,
  platform text not null check (platform in (
    'site', 'application', 'facebook', 'instagram', 'x', 'tiktok', 'youtube',
    'linkedin', 'messagerie', 'partenaire'
  )),
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '' check (char_length(body) <= 12000),
  status text not null default 'brouillon' check (status in (
    'brouillon', 'en_preparation', 'a_valider', 'validee', 'programmee', 'publiee', 'refusee', 'archivee'
  )),
  scheduled_at timestamptz,
  validated_by uuid references auth.users (id) on delete set null,
  validated_at timestamptz,
  published_at timestamptz,
  published_url text not null default '' check (char_length(published_url) <= 2048),
  review_note text not null default '' check (char_length(review_note) <= 2000),
  performance jsonb not null default '{}'::jsonb check (jsonb_typeof(performance) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (event_id is not null or subject_id is not null)
);

create index if not exists editorial_publications_calendar_idx
  on public.editorial_publications (scheduled_at, status, platform)
  where archived_at is null;
create index if not exists editorial_publications_event_idx
  on public.editorial_publications (event_id, status)
  where archived_at is null;
create index if not exists editorial_publications_subject_idx
  on public.editorial_publications (subject_id, status)
  where archived_at is null;

create table if not exists public.editorial_archives (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.editorial_events (id) on delete set null,
  subject_id uuid references public.production_subjects (id) on delete set null,
  publication_id uuid references public.editorial_publications (id) on delete set null,
  title text not null check (char_length(title) between 1 and 240),
  summary text not null default '' check (char_length(summary) <= 4000),
  format text not null default '' check (char_length(format) <= 100),
  country text not null default '' check (char_length(country) <= 100),
  people text[] not null default '{}',
  topics text[] not null default '{}',
  rights text not null default '' check (char_length(rights) <= 2000),
  storage_url text not null default '' check (char_length(storage_url) <= 2048),
  original_date date,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  indexed_by uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (event_id is not null or subject_id is not null or publication_id is not null)
);

create index if not exists editorial_archives_title_idx
  on public.editorial_archives (title)
  where archived_at is null;
create index if not exists editorial_archives_country_date_idx
  on public.editorial_archives (country, original_date desc)
  where archived_at is null;
create index if not exists editorial_archives_topics_gin_idx
  on public.editorial_archives using gin (topics)
  where archived_at is null;
create index if not exists editorial_archives_people_gin_idx
  on public.editorial_archives using gin (people)
  where archived_at is null;

drop trigger if exists editorial_publications_updated_at on public.editorial_publications;
create trigger editorial_publications_updated_at
  before update on public.editorial_publications
  for each row execute function public.set_editorial_updated_at();
drop trigger if exists editorial_archives_updated_at on public.editorial_archives;
create trigger editorial_archives_updated_at
  before update on public.editorial_archives
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_publication_audit on public.editorial_publications;
create trigger editorial_publication_audit
  after insert or update on public.editorial_publications
  for each row execute function public.audit_editorial_governance('publication');
drop trigger if exists editorial_archive_audit on public.editorial_archives;
create trigger editorial_archive_audit
  after insert or update on public.editorial_archives
  for each row execute function public.audit_editorial_governance('archive');

alter table public.editorial_publications enable row level security;
alter table public.editorial_archives enable row level security;
revoke all on public.editorial_publications from anon, authenticated;
revoke all on public.editorial_archives from anon, authenticated;
grant all on public.editorial_publications to service_role;
grant all on public.editorial_archives to service_role;

alter table public.editorial_activity
  drop constraint if exists editorial_activity_entity_type_check;
alter table public.editorial_activity
  add constraint editorial_activity_entity_type_check
  check (entity_type in (
    'source', 'watch_item', 'verification', 'event', 'subject',
    'conference', 'decision', 'mission', 'task', 'publication', 'archive'
  ));
