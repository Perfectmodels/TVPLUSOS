-- Run on a disposable, migrated test database with at least one test auth user.
-- Never run against production. All fixtures are rolled back.
begin;
do $$
declare
  actor uuid;
  src uuid;
  dst uuid;
  result jsonb;
  total integer;
  duplicate_rejected boolean := false;
begin
  select id into actor from auth.users limit 1;
  if actor is null then raise exception 'Create a test auth user first'; end if;
  insert into public.production_conductors(name, air_date, created_by)
    values ('Test modèle ' || gen_random_uuid()::text, date '2099-01-01', actor)
    returning id into src;
  insert into public.production_subjects(
    conductor_id,title,subject_type,duration_seconds,position,guest_names,script,studio_notes,workflow_state,presenter_ready,created_by,updated_by
  ) values
    (src,'Lancement','lancement',60,1,array['Invité test'],'Ancien texte','Anciennes notes','livre',true,actor,actor),
    (src,'Reportage','reportage',180,5,'{}','','','a_ecrire',false,actor,actor);
  result := public.duplicate_production_conductor(src,date '2099-01-02',actor);
  dst := (result->>'id')::uuid;
  if dst is null or dst=src or (result->>'source_conductor_id')::uuid is distinct from src then
    raise exception 'New edition or source trace invalid';
  end if;
  select count(*) into total from public.production_subjects where conductor_id=dst;
  if total<>2 then raise exception 'Expected 2 copied sequences'; end if;
  if not exists(select 1 from public.production_subjects where conductor_id=dst and title='Lancement' and position=0 and duration_seconds=60)
     or not exists(select 1 from public.production_subjects where conductor_id=dst and title='Reportage' and position=1 and duration_seconds=180) then
    raise exception 'Sequence structure not preserved';
  end if;
  if exists(select 1 from public.production_subjects where conductor_id=dst and (
    cardinality(guest_names)<>0 or script<>'' or studio_notes<>'' or jri_id is not null or
    workflow_state<>'a_ecrire' or presenter_ready or live_state<>'en_attente' or
    delivered_at is not null or broadcast_at is not null or actual_started_at is not null
  )) then raise exception 'Stale data carried into new edition'; end if;
  begin
    perform public.duplicate_production_conductor(src,date '2099-01-02',actor);
  exception when unique_violation then duplicate_rejected := true;
  end;
  if not duplicate_rejected then raise exception 'Duplicate date not rejected'; end if;
  if not exists(select 1 from public.production_subjects where conductor_id=src and script='Ancien texte') then
    raise exception 'Source edition was modified';
  end if;
  if has_function_privilege('anon','public.duplicate_production_conductor(uuid,date,uuid)','EXECUTE')
    or has_function_privilege('authenticated','public.duplicate_production_conductor(uuid,date,uuid)','EXECUTE') then
    raise exception 'RPC exposed to client roles';
  end if;
end;
$$;
rollback;
