CREATE OR REPLACE FUNCTION public.advance_production_live_state(p_subject_id uuid, p_action text, p_actor uuid, p_note text DEFAULT ''::text)
 RETURNS production_subjects
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  subject_row public.production_subjects;
  previous_state text;
  next_state text;
  event_time timestamptz := clock_timestamp();
  v_actual_seconds integer;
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

  if p_action in ('pret','demarrer') and exists(select 1 from public.production_conductors where id=subject_row.conductor_id and workflow_state in ('clos','archive')) then
    raise exception using errcode='23514',message='Édition clôturée ou archivée.';
  end if;
  previous_state := subject_row.live_state;
  next_state := previous_state;
  v_actual_seconds := subject_row.actual_duration_seconds;

  if p_action = 'pret' and previous_state = 'en_attente' then
    next_state := 'pret';
  elsif p_action = 'demarrer' and previous_state in ('en_attente','pret') then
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
    v_actual_seconds := greatest(0, floor(extract(epoch from (event_time - subject_row.actual_started_at)))::integer);
  elsif p_action = 'sauter' and previous_state in ('en_attente', 'pret', 'antenne') then
    next_state := 'saute';
    if previous_state = 'antenne' and subject_row.actual_started_at is not null then
      v_actual_seconds := greatest(0, floor(extract(epoch from (event_time - subject_row.actual_started_at)))::integer);
    end if;
  elsif p_action = 'reinitialiser' and previous_state <> 'antenne' then
    next_state := 'en_attente';
    v_actual_seconds := null;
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
      actual_duration_seconds = v_actual_seconds,
      workflow_state = case when p_action = 'terminer' then 'diffuse' else workflow_state end,
      broadcast_at = case when p_action = 'terminer' then coalesce(broadcast_at, event_time) else broadcast_at end,
      updated_by = p_actor,
      updated_at = event_time
  where id = subject_row.id
  returning * into subject_row;

  insert into public.production_live_events
    (conductor_id, subject_id, action, from_state, to_state, occurred_at, actual_duration_seconds, note, actor_id)
  values
    (subject_row.conductor_id, subject_row.id, p_action, previous_state, next_state, event_time, v_actual_seconds, left(coalesce(p_note, ''), 1000), p_actor);

  return subject_row;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.take_production_sequence(p_conductor uuid, p_current uuid, p_next uuid, p_actor uuid)
 RETURNS production_subjects
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare current_row public.production_subjects; next_row public.production_subjects;
begin
 if p_current is not null then
  select * into current_row from public.production_subjects where id=p_current and conductor_id=p_conductor and archived_at is null for update;
  if not found or current_row.live_state<>'antenne' then raise exception using errcode='23514',message='Le direct a changé. Actualisez la régie.';end if;
 end if;
 select * into next_row from public.production_subjects where id=p_next and conductor_id=p_conductor and archived_at is null for update;
 if not found or next_row.live_state not in ('en_attente','pret') then raise exception using errcode='23514',message='Séquence déjà traitée ou indisponible.';end if;
 if p_current is not null and next_row.position<=current_row.position then raise exception using errcode='23514',message='La prochaine séquence doit suivre la séquence active.';end if;
 perform id from public.production_conductors where id=p_conductor and archived_at is null for update;
 if not found then raise exception using errcode='23514',message='Conducteur introuvable.';end if;
 if exists(select 1 from public.production_subjects where conductor_id=p_conductor and archived_at is null and live_state='antenne' and (p_current is null or id<>p_current)) then raise exception using errcode='23514',message='Une autre séquence est à l’antenne.';end if;
 if p_current is not null then perform public.advance_production_live_state(p_current,'terminer',p_actor,'Top séquence suivante');end if;
 select * into next_row from public.advance_production_live_state(p_next,'demarrer',p_actor,'Top antenne');
 return next_row;
end $function$
;
