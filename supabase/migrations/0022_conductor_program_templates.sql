begin;
alter table public.production_conductors
  add column if not exists template_key text,
  add column if not exists target_duration_seconds integer
    check (target_duration_seconds between 600 and 43200);
create index if not exists production_conductors_template_date_idx
  on public.production_conductors(template_key,air_date desc)
  where archived_at is null;

-- Server-generated template slots only; no browser role may call this RPC.
create or replace function public.create_production_edition(
  p_name text,p_air_date date,p_actor uuid,p_template_key text,
  p_target_seconds integer,p_slots jsonb,p_source_id uuid,p_copy_content boolean
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  source_row public.production_conductors;
  new_row public.production_conductors;
  slot_count integer;
begin
  if p_actor is null or p_air_date is null or p_name is null or
     char_length(btrim(p_name)) not between 1 and 120 or
     (p_target_seconds is not null and p_target_seconds not between 600 and 43200) or
     (p_template_key is not null and p_template_key !~ '^[a-z0-9-]{1,80}$') then
    raise exception using errcode='22023',message='Informations de l’édition invalides.';
  end if;
  if p_source_id is not null then
    if p_slots is not null then raise exception using errcode='22023',message='Choisir une seule source.'; end if;
    -- Same per-conductor lock as append/reorder; source is not changed.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_source_id::text,73421));
    select * into source_row from public.production_conductors
      where id=p_source_id and archived_at is null;
    if not found then raise exception using errcode='P0002',message='Conducteur source introuvable.'; end if;
    if source_row.air_date=p_air_date then raise exception using errcode='23505',message='Cette édition existe déjà.'; end if;
    p_name:=source_row.name;
    p_template_key:=source_row.template_key;
    p_target_seconds:=coalesce(p_target_seconds,source_row.target_duration_seconds);
  elsif p_slots is not null then
    if jsonb_typeof(p_slots) <> 'array' then raise exception using errcode='22023',message='Séquences invalides.'; end if;
    slot_count:=jsonb_array_length(p_slots);
    if p_template_key is null or p_target_seconds is null or slot_count not between 1 and 200 or
      exists(select 1 from jsonb_array_elements(p_slots) x where
        jsonb_typeof(x) <> 'object' or coalesce(char_length(btrim(x->>'title')),0) not between 1 and 180 or
        coalesce(x->>'subject_type','') not in ('lancement','reportage','duplex','chronique','plateau','interview') or
        coalesce(x->>'duration_seconds','') !~ '^[0-9]{1,5}$') then
      raise exception using errcode='22023',message='Séquences invalides.';
    end if;
    if (select sum((x->>'duration_seconds')::integer) from jsonb_array_elements(p_slots) x) <> p_target_seconds
       or exists(select 1 from jsonb_array_elements(p_slots) x where (x->>'duration_seconds')::integer <= 0) then
      raise exception using errcode='22023',message='La durée du modèle ne correspond pas à la cible.';
    end if;
  end if;

  insert into public.production_conductors(name,air_date,created_by,source_conductor_id,template_key,target_duration_seconds)
    values(btrim(p_name),p_air_date,p_actor,p_source_id,p_template_key,p_target_seconds)
    returning * into new_row;

  if p_source_id is not null then
    insert into public.production_subjects(
      conductor_id,title,show_name,subject_type,duration_seconds,position,
      angle,script,studio_notes,camera_source,created_by,updated_by
    )
    select new_row.id,s.title,s.show_name,s.subject_type,s.duration_seconds,
      (row_number() over(order by s.position,s.created_at,s.id)-1)::integer,
      case when p_copy_content then s.angle else '' end,
      case when p_copy_content then s.script else '' end,
      case when p_copy_content then s.studio_notes else '' end,
      case when p_copy_content then s.camera_source else '' end,p_actor,p_actor
    from public.production_subjects s where s.conductor_id=p_source_id and s.archived_at is null
    order by s.position,s.created_at,s.id;
  elsif p_slots is not null then
    insert into public.production_subjects(conductor_id,title,show_name,subject_type,duration_seconds,position,created_by,updated_by)
    select new_row.id,x.value->>'title',new_row.name,x.value->>'subject_type',
      (x.value->>'duration_seconds')::integer,(x.ordinality-1)::integer,p_actor,p_actor
    from jsonb_array_elements(p_slots) with ordinality x(value,ordinality) order by x.ordinality;
  end if;
  return to_jsonb(new_row);
end;
$$;
revoke all on function public.create_production_edition(text,date,uuid,text,integer,jsonb,uuid,boolean) from public,anon,authenticated;
grant execute on function public.create_production_edition(text,date,uuid,text,integer,jsonb,uuid,boolean) to service_role;
commit;
