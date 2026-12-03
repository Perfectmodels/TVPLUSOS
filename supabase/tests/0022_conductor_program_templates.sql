-- Test on a disposable migrated database only.
begin;
do $$
declare
  actor uuid;
  src uuid;
  dst uuid;
  result jsonb;
  show_name_test text := 'Test émission '||gen_random_uuid();
  rejected boolean := false;
  bad_duration boolean := false;
begin
  select id into actor from auth.users limit 1;
  if actor is null then raise exception 'Create a test auth user first'; end if;
  result := public.create_production_edition(show_name_test,date '2099-01-01',actor,'mid-info-de-la-semaine',10800,
    '[{"title":"Dossier 1","subject_type":"reportage","duration_seconds":3600},{"title":"Invité plateau","subject_type":"plateau","duration_seconds":7200}]'::jsonb,null,false);
  src := (result->>'id')::uuid;
  if (select sum(duration_seconds) from public.production_subjects where conductor_id=src)<>10800
      or (select count(*) from public.production_subjects where conductor_id=src)<>2 then
    raise exception 'Template generation failed';
  end if;
  update public.production_subjects set angle='Angle', script='Script', studio_notes='Régie',
    guest_names=array['Ancien invité'],workflow_state='livre',presenter_ready=true
    where conductor_id=src and position=0;
  result := public.create_production_edition(show_name_test,date '2099-01-02',actor,null,null,null,src,true);
  dst := (result->>'id')::uuid;
  if dst=src or (result->>'source_conductor_id')::uuid is distinct from src
     or (result->>'target_duration_seconds')::integer is distinct from 10800 then
    raise exception 'Copy metadata invalid';
  end if;
  if not exists(select 1 from public.production_subjects where conductor_id=dst and position=0
      and script='Script' and angle='Angle' and studio_notes='Régie' and cardinality(guest_names)=0
      and workflow_state='a_ecrire' and not presenter_ready and delivered_at is null
      and live_state='en_attente') then raise exception 'Copied content or state incorrect'; end if;
  update public.production_subjects set title='Nouveau titre' where conductor_id=dst and position=0;
  if not exists(select 1 from public.production_subjects where conductor_id=src and title='Dossier 1') then
    raise exception 'Source modified';
  end if;
  begin
    perform public.create_production_edition(show_name_test,date '2099-01-02',actor,null,null,null,src,true);
  exception when unique_violation then rejected:=true;
  end;
  begin
    perform public.create_production_edition(show_name_test,date '2099-01-03',actor,'test',2700,
      '[{"title":"Reportage","subject_type":"reportage","duration_seconds":60}]'::jsonb,null,false);
  exception when invalid_parameter_value then bad_duration:=true;
  end;
  if not rejected or not bad_duration then raise exception 'Invalid edition accepted'; end if;
  if exists(select 1 from public.production_conductors where production_conductors.name=show_name_test and air_date=date '2099-01-03') then
    raise exception 'Invalid edition persisted';
  end if;
  if has_function_privilege('anon','public.create_production_edition(text,date,uuid,text,integer,jsonb,uuid,boolean)','EXECUTE')
     or has_function_privilege('authenticated','public.create_production_edition(text,date,uuid,text,integer,jsonb,uuid,boolean)','EXECUTE') then
    raise exception 'RPC exposed to browser';
  end if;
end;
$$;
rollback;
