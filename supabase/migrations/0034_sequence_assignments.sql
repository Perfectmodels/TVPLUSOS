begin;
alter table public.production_subjects
 add column if not exists responsible_member_id uuid references public.membres(id) on delete restrict,
 add column if not exists responsible_name text not null default '',
 add column if not exists booked_speaker_ids uuid[] not null default '{}';
create index if not exists production_subjects_responsible_member_idx on public.production_subjects(responsible_member_id) where archived_at is null;
create or replace function public.tvplus_sequence_assignments() returns trigger
language plpgsql security invoker set search_path='' as $assignment$
declare m public.membres; c public.production_conductors; n integer; names text[]; speaker record;
begin
 if tg_op='UPDATE' and new.responsible_member_id is not distinct from old.responsible_member_id and new.booked_speaker_ids is not distinct from old.booked_speaker_ids then return new; end if;
 if new.responsible_member_id is not null then
  select * into m from public.membres where id=new.responsible_member_id and statut='actif' and (role in ('journaliste','correspondant') or fonctions_metier&&array['journaliste','correspondant']::text[]);
  if not found then raise exception using errcode='23514',message='Sélectionnez un journaliste ou correspondant actif.';end if;
  new.responsible_name:=m.nom;
 else new.responsible_name:='';end if;
 if cardinality(new.booked_speaker_ids)>0 then
  if new.subject_type<>'plateau' or new.title not like '[Débat] %' then raise exception using errcode='23514',message='Les réservations de cette modale sont réservées au débat.';end if;
  select count(distinct id) into n from unnest(new.booked_speaker_ids) id;
  if n not between 2 and 4 or n<>cardinality(new.booked_speaker_ids) then raise exception using errcode='23514',message='Sélectionnez deux à quatre intervenants distincts.';end if;
  select * into c from public.production_conductors where id=new.conductor_id and archived_at is null for update;
  if not found or exists(select 1 from public.production_subjects where conductor_id=new.conductor_id and live_state='antenne' and archived_at is null) then raise exception using errcode='23514',message='Édition indisponible ou en cours de diffusion.';end if;
  select array_agg(s.name order by x.ord),count(s.id) into names,n from unnest(new.booked_speaker_ids) with ordinality x(id,ord) join public.tv_speakers s on s.id=x.id;
  if n<>cardinality(new.booked_speaker_ids) then raise exception using errcode='23514',message='Un intervenant sélectionné est introuvable.';end if;
  new.guest_names:=names;
  for speaker in select id,name,email,phone from public.tv_speakers where id=any(new.booked_speaker_ids) loop
   insert into public.production_guests(speaker_id,conductor_id,name,email,phone,show_name,air_date,invited_by)
   values(speaker.id,c.id,speaker.name,speaker.email,speaker.phone,c.name,c.air_date,coalesce(new.updated_by,new.created_by))
   on conflict(speaker_id,conductor_id) where archived_at is null and conductor_id is not null do nothing;
  end loop;
 end if;
 return new;
end $assignment$;
revoke all on function public.tvplus_sequence_assignments() from public,anon,authenticated;
grant execute on function public.tvplus_sequence_assignments() to service_role;
create trigger tvplus_sequence_assignments before insert or update of responsible_member_id,booked_speaker_ids on public.production_subjects for each row execute function public.tvplus_sequence_assignments();
-- Structured conductor creation uses the same atomic assignment/booking trigger.
create or replace function public.create_structured_conductor(p_header jsonb,p_sequences jsonb) returns public.production_conductors
language plpgsql security invoker set search_path='' as $structured$
declare c public.production_conductors; s jsonb;
begin
 insert into public.production_conductors(name,air_date,created_by,show_id,planned_start,planned_duration_seconds,edition_theme)
 values(p_header->>'name',(p_header->>'air_date')::date,(p_header->>'created_by')::uuid,p_header->>'show_id',(p_header->>'planned_start')::time,(p_header->>'planned_duration_seconds')::integer,coalesce(p_header->>'edition_theme','')) returning * into c;
 for s in select value from jsonb_array_elements(p_sequences) loop
  insert into public.production_subjects(conductor_id,position,show_name,subject_type,title,angle,duration_seconds,guest_names,script,studio_notes,created_by,updated_by,block_id,block_title,responsible_member_id,booked_speaker_ids)
  values(c.id,(s->>'position')::integer,s->>'show_name',s->>'subject_type',s->>'title',s->>'angle',(s->>'duration_seconds')::integer,array(select jsonb_array_elements_text(s->'guest_names')),s->>'script',s->>'studio_notes',c.created_by,c.created_by,s->>'block_id',coalesce(s->>'block_title',''),nullif(s->>'responsible_member_id','')::uuid,array(select value::uuid from jsonb_array_elements_text(coalesce(s->'booked_speaker_ids','[]'::jsonb))));
 end loop;
 return c;
end $structured$;
revoke all on function public.create_structured_conductor(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.create_structured_conductor(jsonb,jsonb) to service_role;
commit;
