create table if not exists public.editorial_conferences (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 180),
  conference_type text not null check (conference_type in (
    'generale', 'tranche', 'emission', 'numerique', 'speciale', 'crise', 'bilan'
  )),
  starts_at timestamptz not null,
  description text not null default '' check (char_length(description) <= 4000),
  status text not null default 'planifiee' check (status in (
    'planifiee', 'ouverte', 'en_cours', 'cloturee', 'annulee', 'archivee'
  )),
  moderator_id uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists editorial_conferences_schedule_idx
  on public.editorial_conferences (starts_at desc, status)
  where archived_at is null;

create table if not exists public.editorial_conference_participants (
  conference_id uuid not null references public.editorial_conferences (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  attendance text not null default 'invite' check (attendance in ('invite', 'confirme', 'present', 'absent')),
  created_at timestamptz not null default now(),
  primary key (conference_id, profile_id)
);

create index if not exists editorial_conference_participants_profile_idx
  on public.editorial_conference_participants (profile_id, conference_id);

create table if not exists public.editorial_conference_events (
  conference_id uuid not null references public.editorial_conferences (id) on delete cascade,
  event_id uuid not null references public.editorial_events (id) on delete restrict,
  agenda_note text not null default '' check (char_length(agenda_note) <= 1000),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (conference_id, event_id)
);

create table if not exists public.editorial_decisions (
  id uuid primary key default gen_random_uuid(),
  conference_id uuid references public.editorial_conferences (id) on delete set null,
  event_id uuid references public.editorial_events (id) on delete set null,
  watch_item_id uuid references public.editorial_watch_items (id) on delete set null,
  decision_type text not null check (decision_type in (
    'traiter', 'ne_pas_traiter', 'poursuivre_verification', 'envoyer_equipe',
    'preparer_duplex', 'inviter_intervenant', 'modifier_angle', 'reporter', 'annuler', 'diffuser_urgence'
  )),
  rationale text not null default '' check (char_length(rationale) <= 3000),
  status text not null default 'a_executer' check (status in ('a_executer', 'en_cours', 'executee', 'annulee')),
  assigned_to uuid references auth.users (id) on delete set null,
  due_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  check (event_id is not null or watch_item_id is not null)
);

create index if not exists editorial_decisions_event_idx
  on public.editorial_decisions (event_id, status, created_at desc)
  where archived_at is null;
create index if not exists editorial_decisions_assignee_idx
  on public.editorial_decisions (assigned_to, status, due_at)
  where archived_at is null;

create table if not exists public.editorial_missions (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid unique references public.editorial_decisions (id) on delete set null,
  event_id uuid references public.editorial_events (id) on delete set null,
  subject_id uuid references public.production_subjects (id) on delete set null,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '' check (char_length(description) <= 4000),
  location text not null default '' check (char_length(location) <= 180),
  priority text not null default 'normale' check (priority in ('faible', 'normale', 'importante', 'urgente')),
  status text not null default 'a_affecter' check (status in (
    'a_affecter', 'affectee', 'acceptee', 'refusee', 'en_cours', 'bloquee',
    'en_retard', 'livree', 'a_corriger', 'validee', 'annulee', 'cloturee'
  )),
  assigned_to uuid references auth.users (id) on delete set null,
  starts_at timestamptz,
  due_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists editorial_missions_status_due_idx
  on public.editorial_missions (status, due_at)
  where archived_at is null;
create index if not exists editorial_missions_assignee_idx
  on public.editorial_missions (assigned_to, status, due_at)
  where archived_at is null;

create table if not exists public.editorial_tasks (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.editorial_missions (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 180),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'a_faire' check (status in ('a_faire', 'en_cours', 'bloquee', 'terminee')),
  assigned_to uuid references auth.users (id) on delete set null,
  due_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists editorial_tasks_mission_idx
  on public.editorial_tasks (mission_id, status, due_at)
  where archived_at is null;
create index if not exists editorial_tasks_assignee_idx
  on public.editorial_tasks (assigned_to, status, due_at)
  where archived_at is null;

drop trigger if exists editorial_conferences_updated_at on public.editorial_conferences;
create trigger editorial_conferences_updated_at
  before update on public.editorial_conferences
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_decisions_updated_at on public.editorial_decisions;
create trigger editorial_decisions_updated_at
  before update on public.editorial_decisions
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_missions_updated_at on public.editorial_missions;
create trigger editorial_missions_updated_at
  before update on public.editorial_missions
  for each row execute function public.set_editorial_updated_at();

drop trigger if exists editorial_tasks_updated_at on public.editorial_tasks;
create trigger editorial_tasks_updated_at
  before update on public.editorial_tasks
  for each row execute function public.set_editorial_updated_at();

create or replace function public.audit_editorial_governance()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  row_data jsonb;
  event_action text;
  actor uuid;
  entity_type text := tg_argv[0];
  entity_title text;
begin
  row_data := to_jsonb(new);
  if tg_op = 'INSERT' then
    event_action := 'create';
    actor := nullif(row_data ->> 'created_by', '')::uuid;
  else
    event_action := case
      when nullif(to_jsonb(old) ->> 'archived_at', 'null') is null
        and nullif(row_data ->> 'archived_at', 'null') is not null then 'archive'
      else 'update'
    end;
    actor := nullif(row_data ->> 'updated_by', '')::uuid;
  end if;
  entity_title := coalesce(row_data ->> 'title', row_data ->> 'decision_type', 'Élément éditorial');

  insert into public.editorial_activity (actor_id, entity_type, entity_id, action, summary)
  values (
    actor,
    entity_type,
    (row_data ->> 'id')::uuid,
    event_action,
    case event_action
      when 'create' then 'Création ' || entity_type || ' : ' || entity_title
      when 'archive' then 'Archivage ' || entity_type || ' : ' || entity_title
      else 'Mise à jour ' || entity_type || ' : ' || entity_title
    end
  );
  return new;
end;
$$;

drop trigger if exists editorial_conference_audit on public.editorial_conferences;
create trigger editorial_conference_audit
  after insert or update on public.editorial_conferences
  for each row execute function public.audit_editorial_governance('conference');

drop trigger if exists editorial_decision_audit on public.editorial_decisions;
create trigger editorial_decision_audit
  after insert or update on public.editorial_decisions
  for each row execute function public.audit_editorial_governance('decision');

drop trigger if exists editorial_mission_audit on public.editorial_missions;
create trigger editorial_mission_audit
  after insert or update on public.editorial_missions
  for each row execute function public.audit_editorial_governance('mission');

drop trigger if exists editorial_task_audit on public.editorial_tasks;
create trigger editorial_task_audit
  after insert or update on public.editorial_tasks
  for each row execute function public.audit_editorial_governance('task');

alter table public.editorial_conferences enable row level security;
alter table public.editorial_conference_participants enable row level security;
alter table public.editorial_conference_events enable row level security;
alter table public.editorial_decisions enable row level security;
alter table public.editorial_missions enable row level security;
alter table public.editorial_tasks enable row level security;

revoke all on public.editorial_conferences from anon, authenticated;
revoke all on public.editorial_conference_participants from anon, authenticated;
revoke all on public.editorial_conference_events from anon, authenticated;
revoke all on public.editorial_decisions from anon, authenticated;
revoke all on public.editorial_missions from anon, authenticated;
revoke all on public.editorial_tasks from anon, authenticated;

grant all on public.editorial_conferences to service_role;
grant all on public.editorial_conference_participants to service_role;
grant all on public.editorial_conference_events to service_role;
grant all on public.editorial_decisions to service_role;
grant all on public.editorial_missions to service_role;
grant all on public.editorial_tasks to service_role;

alter table public.editorial_activity
  drop constraint if exists editorial_activity_entity_type_check;
alter table public.editorial_activity
  add constraint editorial_activity_entity_type_check
  check (entity_type in (
    'source', 'watch_item', 'verification', 'event', 'subject',
    'conference', 'decision', 'mission', 'task'
  ));
