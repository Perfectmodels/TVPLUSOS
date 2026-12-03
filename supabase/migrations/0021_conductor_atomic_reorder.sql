-- Additive. Apply after all existing migrations, including the V2 reuse migration.
begin;

-- Serialize additions and reorder operations within the same conductor only.
-- Existing duplicate positions are tolerated until the next successful reorder.
create or replace function public.assign_production_subject_position()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.conductor_id::text, 73421));
  if not exists (select 1 from public.production_conductors c where c.id=new.conductor_id and c.archived_at is null) then
    raise exception using errcode='P0002', message='Conducteur introuvable.';
  end if;
  select coalesce(max(s.position), -1)+1 into new.position
    from public.production_subjects s where s.conductor_id=new.conductor_id and s.archived_at is null;
  return new;
end;
$$;
revoke all on function public.assign_production_subject_position() from public, anon, authenticated;
grant execute on function public.assign_production_subject_position() to service_role;
drop trigger if exists production_subject_append_position on public.production_subjects;
create trigger production_subject_append_position before insert on public.production_subjects
for each row execute function public.assign_production_subject_position();

create or replace function public.reorder_production_subjects(
  p_conductor_id uuid, p_expected uuid[], p_order uuid[], p_actor uuid
) returns void language plpgsql security invoker set search_path = ''
as $$
declare actual uuid[];
begin
  if p_actor is null or p_expected is null or p_order is null
     or cardinality(p_order) not between 1 and 500
     or cardinality(p_expected) <> cardinality(p_order)
     or array_position(p_order,null::uuid) is not null
     or (select count(distinct id) from unnest(p_order) as x(id)) <> cardinality(p_order)
     or not (p_order @> p_expected and p_expected @> p_order) then
    raise exception using errcode='22023', message='Ordre de séquences invalide.';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_conductor_id::text, 73421));
  if not exists (select 1 from public.production_conductors c where c.id=p_conductor_id and c.archived_at is null) then
    raise exception using errcode='P0002', message='Conducteur introuvable.';
  end if;
  -- Lock existing rows in a stable order; no parent row lock to avoid inversion
  -- with the live-control procedure (which locks a subject first).
  perform s.id from public.production_subjects s where s.conductor_id=p_conductor_id
    and s.archived_at is null order by s.id for update;
  select array_agg(s.id order by s.position,s.created_at,s.id) into actual
    from public.production_subjects s where s.conductor_id=p_conductor_id and s.archived_at is null;
  if actual is distinct from p_expected then
    raise exception using errcode='40001', message='Le conducteur a changé. Rechargez-le.';
  end if;
  if exists (select 1 from public.production_subjects s where s.conductor_id=p_conductor_id
             and s.archived_at is null and s.live_state='antenne') then
    raise exception using errcode='55000', message='Réorganisation indisponible pendant une séquence à l’antenne.';
  end if;
  update public.production_subjects s
    set position=(x.ordinality-1)::integer, updated_by=p_actor
    from unnest(p_order) with ordinality as x(id,ordinality)
    where s.id=x.id and s.conductor_id=p_conductor_id and s.archived_at is null
      and s.position is distinct from (x.ordinality-1)::integer;
end;
$$;
revoke all on function public.reorder_production_subjects(uuid,uuid[],uuid[],uuid) from public, anon, authenticated;
grant execute on function public.reorder_production_subjects(uuid,uuid[],uuid[],uuid) to service_role;
commit;
