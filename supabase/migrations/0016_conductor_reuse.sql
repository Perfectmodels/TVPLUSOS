-- Additive migration. Apply only after 0005 through 0015 in a test environment.
begin;
alter table public.production_conductors
  add column if not exists source_conductor_id uuid references public.production_conductors(id) on delete set null;
create index if not exists production_conductors_source_idx on public.production_conductors(source_conductor_id);

-- The existing unique(name, air_date) constraint arbitrates concurrent creation.
-- All inserts are atomic; a failed sequence rolls back the entire edition.
create or replace function public.duplicate_production_conductor(
  p_source_id uuid, p_air_date date, p_actor uuid
) returns jsonb
language plpgsql security invoker set search_path = public
as $$
declare
  source_row public.production_conductors;
  new_row public.production_conductors;
begin
  if p_air_date is null or p_actor is null then
    raise exception using errcode='22023', message='Date et auteur obligatoires.';
  end if;
  select * into source_row from public.production_conductors
    where id=p_source_id and archived_at is null for update;
  if not found then
    raise exception using errcode='P0002', message='Conducteur source introuvable.';
  end if;
  if source_row.air_date=p_air_date then
    raise exception using errcode='23505', message='Cette édition existe déjà.';
  end if;
  insert into public.production_conductors(name, air_date, created_by, source_conductor_id)
    values(source_row.name, p_air_date, p_actor, source_row.id)
    returning * into new_row;
  -- Reuse structure only: do not propagate personal data, assignments, event
  -- references, old scripts, notes, guests, validations, timing or live status.
  insert into public.production_subjects(
    conductor_id,title,show_name,subject_type,duration_seconds,position,
    created_by,updated_by
  )
  select new_row.id,s.title,s.show_name,s.subject_type,s.duration_seconds,
    (row_number() over(order by s.position,s.created_at,s.id)-1)::integer,
    p_actor,p_actor
  from public.production_subjects s
  where s.conductor_id=source_row.id and s.archived_at is null
  order by s.position,s.created_at,s.id;
  return to_jsonb(new_row);
end;
$$;
revoke all on function public.duplicate_production_conductor(uuid,date,uuid) from public, anon, authenticated;
grant execute on function public.duplicate_production_conductor(uuid,date,uuid) to service_role;
commit;
