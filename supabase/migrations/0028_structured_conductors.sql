begin;
alter table public.production_conductors add column if not exists show_id text, add column if not exists planned_start time, add column if not exists planned_duration_seconds integer check(planned_duration_seconds between 60 and 86400), add column if not exists edition_theme text not null default '';
alter table public.production_subjects add column if not exists block_id text, add column if not exists block_title text not null default '' check(char_length(block_title)<=120);
create index if not exists production_conductors_show_date_idx on public.production_conductors(show_id,air_date);
create index if not exists production_subjects_block_idx on public.production_subjects(conductor_id,block_id,position);
-- Existing rows remain unchanged. Atomic insertion of the header and all sequences.
create or replace function public.create_structured_conductor(p_header jsonb,p_sequences jsonb) returns public.production_conductors
language plpgsql security invoker set search_path='' as $$
declare c public.production_conductors; s jsonb;
begin
 insert into public.production_conductors(name,air_date,created_by,show_id,planned_start,planned_duration_seconds,edition_theme)
 values(p_header->>'name',(p_header->>'air_date')::date,(p_header->>'created_by')::uuid,p_header->>'show_id',(p_header->>'planned_start')::time,(p_header->>'planned_duration_seconds')::integer,coalesce(p_header->>'edition_theme','')) returning * into c;
 for s in select value from jsonb_array_elements(p_sequences) loop
 insert into public.production_subjects(conductor_id,position,show_name,subject_type,title,angle,duration_seconds,guest_names,script,studio_notes,created_by,updated_by,block_id,block_title)
 values(c.id,(s->>'position')::integer,s->>'show_name',s->>'subject_type',s->>'title',s->>'angle',(s->>'duration_seconds')::integer,array(select jsonb_array_elements_text(s->'guest_names')),s->>'script',s->>'studio_notes',c.created_by,c.created_by,s->>'block_id',coalesce(s->>'block_title',''));
 end loop;
 return c;
end $$;
revoke all on function public.create_structured_conductor(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.create_structured_conductor(jsonb,jsonb) to service_role;
commit;
