begin;
create or replace function public.apply_ai_conductor(p_edition uuid,p_version timestamptz,p_actor uuid,p_lines jsonb)
returns integer language plpgsql security invoker set search_path='' as $ai$
declare c public.production_conductors; s jsonb; n integer:=0; total integer:=0;
begin
 select * into c from public.production_conductors where id=p_edition and archived_at is null for update;
 if not found or c.workflow_state not in ('brouillon','en_construction','modifie') or c.updated_at is distinct from p_version then
  raise exception using errcode='23514',message='Le conducteur a changé. Actualisez-le.';
 end if;
 if exists(select 1 from public.production_subjects where conductor_id=c.id and archived_at is null) then
  raise exception using errcode='23514',message='Le conducteur contient déjà des séquences.';
 end if;
 if jsonb_typeof(p_lines)<>'array' or jsonb_array_length(p_lines) not between 1 and 100 then
  raise exception using errcode='23514',message='Liste des séquences invalide.';
 end if;
 for s in select value from jsonb_array_elements(p_lines) loop
  if (s->>'duration_seconds')::int not between 1 and 86400 then raise exception using errcode='23514',message='Durée invalide.';end if;
  if (s->>'subject_type'='duplex' or (s->>'subject_type'='reportage' and s->>'title' not like '[Sujet] %' and s->>'title' not like '[Brève] %')) and nullif(s->>'responsible_member_id','') is null then raise exception using errcode='23514',message='JRI responsable obligatoire.';end if;
  if s->>'title' like '[Débat] %' and jsonb_array_length(coalesce(s->'booked_speaker_ids','[]'::jsonb)) not between 2 and 4 then raise exception using errcode='23514',message='Réservez 2 à 4 intervenants.';end if;
  total:=total+(s->>'duration_seconds')::int;
  insert into public.production_subjects(conductor_id,position,title,angle,show_name,subject_type,duration_seconds,script,studio_notes,guest_names,responsible_member_id,booked_speaker_ids,created_by,updated_by)
  values(c.id,n,s->>'title',coalesce(s->>'angle',''),split_part(c.name,' · ',1),s->>'subject_type',(s->>'duration_seconds')::int,coalesce(s->>'script',''),'',array[]::text[],nullif(s->>'responsible_member_id','')::uuid,array(select value::uuid from jsonb_array_elements_text(coalesce(s->'booked_speaker_ids','[]'::jsonb))),p_actor,p_actor);
  n:=n+1;
 end loop;
 if c.planned_duration_seconds is null or total<>c.planned_duration_seconds then raise exception using errcode='23514',message='La durée totale doit correspondre au créneau de l’émission.';end if;
 update public.production_conductors set updated_at=now() where id=c.id;
 return n;
end $ai$;
revoke all on function public.apply_ai_conductor(uuid,timestamptz,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.apply_ai_conductor(uuid,timestamptz,uuid,jsonb) to service_role;
commit;
