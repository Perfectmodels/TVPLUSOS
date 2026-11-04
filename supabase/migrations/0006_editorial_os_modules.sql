-- TV+A OS: shared editorial, broadcast, digital and operations foundation.
-- Additive migration: preserves the existing teams, attendance and production workflows.
-- Apply only after reviewing the schema against the active Supabase project.

alter table public.production_conductors
  add column if not exists workflow_state text not null default 'brouillon'
    check (workflow_state in ('brouillon', 'en_construction', 'a_valider', 'valide', 'modifie', 'verrouille', 'transfere_antenne', 'clos', 'archive')),
  add column if not exists active_version integer not null default 1 check (active_version > 0),
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists locked_at timestamptz;

alter table public.production_subjects
  add column if not exists actual_duration_seconds integer check (actual_duration_seconds is null or actual_duration_seconds between 0 and 86400),
  add column if not exists hidden_at timestamptz,
  add column if not exists technical_dependencies jsonb not null default '[]'::jsonb;

create table if not exists public.editorial_meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  meeting_type text not null default 'conference_redaction',
  scheduled_at timestamptz not null,
  ended_at timestamptz,
  status text not null default 'planifiee' check (status in ('planifiee', 'en_cours', 'terminee', 'annulee', 'archivee')),
  chair_id uuid references public.profiles(id) on delete set null,
  notes text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists editorial_meetings_schedule_idx on public.editorial_meetings(scheduled_at desc);

create table if not exists public.editorial_meeting_topics (
  meeting_id uuid not null references public.editorial_meetings(id) on delete cascade,
  subject_id uuid not null references public.production_subjects(id) on delete cascade,
  proposed_angle text not null default '',
  decision text not null default 'a_discuter' check (decision in ('a_discuter', 'retenu', 'rejete', 'a_retravailler')),
  position integer not null default 0,
  primary key (meeting_id, subject_id)
);

create table if not exists public.editorial_assignments (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.production_subjects(id) on delete cascade,
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_by uuid references public.profiles(id) on delete set null,
  instructions text not null default '',
  due_at timestamptz,
  status text not null default 'assignee' check (status in ('assignee', 'acceptee', 'en_cours', 'soumise', 'a_corriger', 'validee', 'annulee')),
  accepted_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists editorial_assignments_owner_idx on public.editorial_assignments(assigned_to, status, due_at);

create table if not exists public.news_sources (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 160),
  source_type text not null default 'site_web' check (source_type in ('site_web', 'rss', 'agence', 'institution', 'reseau_social', 'autre')),
  url text not null,
  feed_url text,
  category text not null default 'general',
  is_active boolean not null default true,
  last_checked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(url)
);
create index if not exists news_sources_active_idx on public.news_sources(is_active, category);

create table if not exists public.news_items (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.news_sources(id) on delete set null,
  external_id text,
  title text not null check (char_length(title) between 1 and 500),
  url text not null,
  summary text not null default '',
  published_at timestamptz,
  detected_at timestamptz not null default now(),
  category text not null default 'general',
  verification_status text not null default 'a_verifier' check (verification_status in ('a_verifier', 'en_verification', 'confirme', 'infirme', 'non_concluant')),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz,
  linked_subject_id uuid references public.production_subjects(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(source_id, external_id)
);
create index if not exists news_items_detected_idx on public.news_items(detected_at desc);
create index if not exists news_items_verification_idx on public.news_items(verification_status, detected_at desc);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid references public.production_conductors(id) on delete set null,
  conductor_version integer not null default 1,
  channel text not null default 'TV+ Afrique',
  title text not null check (char_length(title) between 1 and 180),
  planned_at timestamptz not null,
  actual_start_at timestamptz,
  actual_end_at timestamptz,
  planned_duration_seconds integer not null default 0 check (planned_duration_seconds >= 0),
  status text not null default 'planifiee' check (status in ('planifiee', 'prete', 'en_cours', 'diffusee', 'interrompue', 'annulee', 'rediffusee', 'archivee')),
  original_broadcast_id uuid references public.broadcasts(id) on delete set null,
  interruption_reason text not null default '',
  recording_asset_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists broadcasts_schedule_idx on public.broadcasts(planned_at desc);
create index if not exists broadcasts_status_idx on public.broadcasts(status, planned_at);

create table if not exists public.production_conductor_versions (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references public.production_conductors(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  snapshot jsonb not null,
  change_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(conductor_id, version_number)
);

create table if not exists public.broadcast_events (
  id uuid primary key default gen_random_uuid(),
  broadcast_id uuid not null references public.broadcasts(id) on delete cascade,
  event_type text not null check (event_type in ('demarrage', 'sequence', 'retard', 'incident', 'interruption', 'reprise', 'fin', 'ajout_tardif', 'autre')),
  title text not null,
  detail text not null default '',
  occurred_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index if not exists broadcast_events_timeline_idx on public.broadcast_events(broadcast_id, occurred_at);

create table if not exists public.media_assets (
  id uuid primary key default gen_random_uuid(),
  storage_bucket text not null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  file_size_bytes bigint not null default 0 check (file_size_bytes >= 0),
  duration_seconds integer,
  width integer,
  height integer,
  media_kind text not null check (media_kind in ('image', 'video', 'audio', 'document', 'autre')),
  caption text not null default '',
  rights_status text not null default 'a_verifier' check (rights_status in ('a_verifier', 'autorise', 'limite', 'expire', 'interdit')),
  rights_expires_at timestamptz,
  sensitivity text not null default 'standard' check (sensitivity in ('standard', 'interne', 'sensible', 'confidentiel')),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(storage_bucket, storage_path)
);
create index if not exists media_assets_kind_idx on public.media_assets(media_kind, created_at desc);

alter table public.broadcasts
  add constraint broadcasts_recording_asset_fk
  foreign key (recording_asset_id) references public.media_assets(id) on delete set null;

create table if not exists public.digital_publications (
  id uuid primary key default gen_random_uuid(),
  source_subject_id uuid references public.production_subjects(id) on delete set null,
  parent_publication_id uuid references public.digital_publications(id) on delete set null,
  platform text not null check (platform in ('site', 'application', 'facebook', 'instagram', 'x', 'tiktok', 'youtube', 'linkedin', 'messagerie', 'partenaire', 'autre')),
  title text not null check (char_length(title) between 1 and 300),
  body text not null default '',
  media_asset_ids uuid[] not null default '{}',
  planned_at timestamptz,
  published_at timestamptz,
  status text not null default 'idee' check (status in ('idee', 'brouillon', 'preparation', 'a_valider', 'validee', 'programmee', 'publiee', 'rejetee', 'retiree', 'archivee')),
  assigned_to uuid references public.profiles(id) on delete set null,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  external_url text,
  external_post_id text,
  stats jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists digital_publications_calendar_idx on public.digital_publications(planned_at, platform, status);
create index if not exists digital_publications_source_idx on public.digital_publications(source_subject_id);

create table if not exists public.archive_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 300),
  description text not null default '',
  archive_type text not null check (archive_type in ('sujet', 'conducteur', 'diffusion', 'publication', 'media', 'document', 'incident', 'autre')),
  source_table text,
  source_id uuid,
  media_asset_id uuid references public.media_assets(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  retention_until timestamptz,
  sensitivity text not null default 'standard' check (sensitivity in ('standard', 'interne', 'sensible', 'confidentiel')),
  archived_by uuid references auth.users(id) on delete set null,
  archived_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references auth.users(id) on delete set null,
  deletion_reason text not null default ''
);
create index if not exists archive_items_search_idx on public.archive_items(archive_type, archived_at desc);
create index if not exists archive_items_retention_idx on public.archive_items(retention_until) where deleted_at is null;

create table if not exists public.os_incidents (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 240),
  description text not null default '',
  incident_type text not null check (incident_type in ('editorial', 'technique', 'antenne', 'securite', 'donnees', 'utilisateur', 'integration', 'connectivite', 'autre')),
  severity text not null default 'normal' check (severity in ('faible', 'normale', 'importante', 'urgente', 'critique')),
  related_type text,
  related_id uuid,
  reported_by uuid references public.profiles(id) on delete set null,
  owner_id uuid references public.profiles(id) on delete set null,
  status text not null default 'signale' check (status in ('signale', 'qualifie', 'assigne', 'en_cours', 'resolu', 'clos', 'reouvert')),
  resolution text not null default '',
  consequences text not null default '',
  resolved_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('resolu', 'clos') or char_length(trim(resolution)) > 0)
);
create index if not exists os_incidents_active_idx on public.os_incidents(severity, created_at desc) where status not in ('clos');
create index if not exists os_incidents_owner_idx on public.os_incidents(owner_id, status);

create table if not exists public.os_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('information', 'rappel', 'action_requise', 'validation', 'retard', 'urgence', 'incident', 'changement_statut', 'conducteur', 'affectation', 'annulation', 'securite')),
  severity text not null default 'normale' check (severity in ('faible', 'normale', 'importante', 'urgente', 'critique')),
  title text not null check (char_length(title) between 1 and 180),
  body text not null default '',
  related_type text,
  related_id uuid,
  requires_acknowledgement boolean not null default false,
  read_at timestamptz,
  acknowledged_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
create index if not exists os_notifications_inbox_idx on public.os_notifications(recipient_id, created_at desc);
create index if not exists os_notifications_unread_idx on public.os_notifications(recipient_id, created_at desc) where read_at is null;

create table if not exists public.os_reports (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 240),
  report_type text not null check (report_type in ('quotidien', 'hebdomadaire', 'mensuel', 'emission', 'incident', 'digital', 'production', 'performance', 'activite', 'direction', 'autre')),
  period_start date not null,
  period_end date not null,
  status text not null default 'brouillon' check (status in ('brouillon', 'genere', 'valide', 'archive')),
  content jsonb not null default '{}'::jsonb,
  generated_by uuid references auth.users(id) on delete set null,
  generated_at timestamptz,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index if not exists os_reports_period_idx on public.os_reports(report_type, period_start desc);

-- Every new operational table is server-managed. API handlers must enforce user role and ownership.
alter table public.editorial_meetings enable row level security;
alter table public.editorial_meeting_topics enable row level security;
alter table public.editorial_assignments enable row level security;
alter table public.news_sources enable row level security;
alter table public.news_items enable row level security;
alter table public.broadcasts enable row level security;
alter table public.production_conductor_versions enable row level security;
alter table public.broadcast_events enable row level security;
alter table public.media_assets enable row level security;
alter table public.digital_publications enable row level security;
alter table public.archive_items enable row level security;
alter table public.os_incidents enable row level security;
alter table public.os_notifications enable row level security;
alter table public.os_reports enable row level security;

revoke all on public.editorial_meetings, public.editorial_meeting_topics, public.editorial_assignments,
  public.news_sources, public.news_items, public.broadcasts, public.production_conductor_versions,
  public.broadcast_events, public.media_assets, public.digital_publications, public.archive_items,
  public.os_incidents, public.os_notifications, public.os_reports from anon, authenticated;

grant all on public.editorial_meetings, public.editorial_meeting_topics, public.editorial_assignments,
  public.news_sources, public.news_items, public.broadcasts, public.production_conductor_versions,
  public.broadcast_events, public.media_assets, public.digital_publications, public.archive_items,
  public.os_incidents, public.os_notifications, public.os_reports to service_role;
