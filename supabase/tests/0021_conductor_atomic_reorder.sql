-- Run exclusively on an isolated migrated test database with a test auth user.
begin;
do $$
declare
  actor uuid;
  c uuid;
  other_c uuid;
  a uuid;
  b uuid;
  x uuid;
  stale_rejected boolean := false;
  foreign_rejected boolean := false;
  live_rejected boolean := false;
begin
  select id into actor from auth.users limit 1;
  if actor is null then raise exception 'Create a test auth user first'; end if;
  insert into public.production_conductors(name,air_date,created_by)
    values('Test ordre '||gen_random_uuid(),date '2099-01-01',actor) returning id into c;
  insert into public.production_conductors(name,air_date,created_by)
    values('Test autre '||gen_random_uuid(),date '2099-01-01',actor) returning id into other_c;
  insert into public.production_subjects(conductor_id,title,subject_type,position,created_by)
    values(c,'A','lancement',77,actor) returning id into a;
  insert into public.production_subjects(conductor_id,title,subject_type,position,created_by)
    values(c,'B','plateau',77,actor) returning id into b;
  insert into public.production_subjects(conductor_id,title,subject_type,created_by)
    values(other_c,'X','plateau',actor) returning id into x;
  if (select position from public.production_subjects where id=a) <> 0
     or (select position from public.production_subjects where id=b) <> 1 then
    raise exception 'Append position invalid';
  end if;
  perform public.reorder_production_subjects(c,array[a,b],array[b,a],actor);
  if (select position from public.production_subjects where id=a) <> 1
     or (select position from public.production_subjects where id=b) <> 0 then
    raise exception 'Reorder failed';
  end if;
  begin
    perform public.reorder_production_subjects(c,array[a,b],array[b,a],actor);
  exception when serialization_failure then stale_rejected := true;
  end;
  begin
    perform public.reorder_production_subjects(c,array[b,a],array[x,a],actor);
  exception when invalid_parameter_value then foreign_rejected := true;
  end;
  if not stale_rejected or not foreign_rejected then raise exception 'Invalid order accepted'; end if;
  update public.production_subjects set live_state='antenne' where id=b;
  begin
    perform public.reorder_production_subjects(c,array[b,a],array[a,b],actor);
  exception when object_not_in_prerequisite_state then live_rejected := true;
  end;
  if not live_rejected then raise exception 'Active on-air sequence was reordered'; end if;
  if (select position from public.production_subjects where id=b) <> 0
     or (select position from public.production_subjects where id=x) <> 0 then
    raise exception 'Failed reorder changed data';
  end if;
  if has_function_privilege('anon','public.reorder_production_subjects(uuid,uuid[],uuid[],uuid)','EXECUTE')
     or has_function_privilege('authenticated','public.reorder_production_subjects(uuid,uuid[],uuid[],uuid)','EXECUTE') then
    raise exception 'RPC exposed to client roles';
  end if;
end;
$$;
rollback;
