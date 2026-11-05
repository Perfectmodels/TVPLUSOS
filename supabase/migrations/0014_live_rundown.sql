alter table public.production_subjects
  add column if not exists live_state text not null default 'en_attente',
  add column if not exists actual_started_at timestamptz,
  add column if not exists actual_ended_at timestamptz,
  add column if not exists actual_duration_seconds integer,
  add column if not exists camera_source text not null default '';

alter table public.production_subjects
  drop constraint if exists production_subjects_live_state_check;
alter table public.production_subjects
  add constraint production_subjects_live_state_check check (
    live_state in ('en_attente', 'pret', 'antenne', 'termine', 'saute')
  );
alter table public.production_subjects
  drop constraint if exists production_subjects_actual_duration_check;
alter table public.production_subjects
  add constraint production_subjects_actual_duration_check check (
    actual_duration_seconds is null or actual_duration_seconds between 0 and 86400
  );
alter table public.production_subjects
  drop constraint if exists production_subjects_camera_source_check;
alter table public.production_subjects
  add constraint production_subjects_camera_source_check check (char_length(camera_source) <= 120);

create unique index if not exists production_subjects_one_live_per_conductor_idx
  on public.production_subjects (conductor_id)
  where live_state = 'antenne' and archived_at is null;

create table if not exists public.production_live_events (
  id uuid primary key default gen_random_uuid(),
  conductor_id uuid not null references public.production_conductors (id) on delete cascade,
  subject_id uuid not null references public.production_subjects (id) on delete cascade,
  action text not null check (action in ('pret', 'demarrer', 'terminer', 'sauter', 'reinitialiser')),
  from_state text not null check (from_state in ('en_attente', 'pret', 'antenne', 'termine', 'saute')),
  to_state text not null check (to_state in ('en_attente', 'pret', 'antenne', 'termine', 'saute')),
  occurred_at timestamptz not null default now(),
  actual_duration_seconds integer,
  note text not null default '' check (char_length(note) <= 1000),
  actor_id uuid references auth.users (id) on delete set null
);

create index if not exists production_live_events_conductor_time_idx
  on public.production_live_events (conductor_id, occurred_at desc);
create index if not exists production_live_events_subject_time_idx
  on public.production_live_events (subject_id, occurred_at desc);
create index if not exists production_live_events_actor_id_idx
  on public.production_live_events (actor_id);

alter table public.production_live_events enable row level security;
revoke all on public.production_live_events from anon, authenticated;
grant all on public.production_live_events to service_role;

create or replace function public.advance_production_live_state(
  p_subject_id uuid,
  p_action text,
  p_actor uuid,
  p_note text default ''
)
returns public.production_subjects
language plpgsql
security definer
set search_path = public
as $$
declare
  subject_row public.production_subjects;
  previous_state text;
  next_state text;
  event_time timestamptz := clock_timestamp();
  duration_seconds integer;
begin
  select * into subject_row
  from public.production_subjects
  where id = p_subject_id and archived_at is null
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Séquence introuvable.';
  end if;

  perform id from public.production_conductors
  where id = subject_row.conductor_id and archived_at is null
  for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Conducteur introuvable.';
  end if;

  previous_state := subject_row.live_state;
  next_state := previous_state;
  duration_seconds := subject_row.actual_duration_seconds;

  if p_action = 'pret' and previous_state = 'en_attente' then
    if not subject_row.presenter_ready or subject_row.workflow_state not in ('livre', 'diffuse') then
      raise exception using errcode = '23514', message = 'La séquence doit être livrée et validée par le présentateur avant le direct.';
    end if;
    next_state := 'pret';
  elsif p_action = 'demarrer' and previous_state = 'pret' then
    if exists (
      select 1 from public.production_subjects
      where conductor_id = subject_row.conductor_id
        and id <> subject_row.id
        and live_state = 'antenne'
        and archived_at is null
    ) then
      raise exception using errcode = '23514', message = 'Une autre séquence est déjà à l’antenne.';
    end if;
    next_state := 'antenne';
  elsif p_action = 'terminer' and previous_state = 'antenne' then
    next_state := 'termine';
    duration_seconds := greatest(0, floor(extract(epoch from (event_time - subject_row.actual_started_at)))::integer);
  elsif p_action = 'sauter' and previous_state in ('en_attente', 'pret', 'antenne') then
    next_state := 'saute';
    if previous_state = 'antenne' and subject_row.actual_started_at is not null then
      duration_seconds := greatest(0, floor(extract(epoch from (event_time - subject_row.actual_started_at)))::integer);
    end if;
  elsif p_action = 'reinitialiser' and previous_state <> 'antenne' then
    next_state := 'en_attente';
    duration_seconds := null;
  else
    raise exception using errcode = '23514', message = 'Cette transition de direct n’est pas autorisée.';
  end if;

  update public.production_subjects
  set live_state = next_state,
      actual_started_at = case
        when p_action = 'demarrer' then event_time
        when p_action = 'reinitialiser' then null
        else actual_started_at
      end,
      actual_ended_at = case
        when p_action in ('terminer', 'sauter') then event_time
        when p_action = 'reinitialiser' then null
        else actual_ended_at
      end,
      actual_duration_seconds = duration_seconds,
      workflow_state = case when p_action = 'terminer' then 'diffuse' else workflow_state end,
      broadcast_at = case when p_action = 'terminer' then coalesce(broadcast_at, event_time) else broadcast_at end,
      updated_by = p_actor,
      updated_at = event_time
  where id = subject_row.id
  returning * into subject_row;

  insert into public.production_live_events
    (conductor_id, subject_id, action, from_state, to_state, occurred_at, actual_duration_seconds, note, actor_id)
  values
    (subject_row.conductor_id, subject_row.id, p_action, previous_state, next_state, event_time, duration_seconds, left(coalesce(p_note, ''), 1000), p_actor);

  return subject_row;
end;
$$;

revoke all on function public.advance_production_live_state(uuid, text, uuid, text) from public, anon, authenticated;
grant execute on function public.advance_production_live_state(uuid, text, uuid, text) to service_role;
