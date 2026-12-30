-- Atomic application of one explicitly selected panel to unassigned debate sequences.
create or replace function public.assign_debate_panel(p_edition uuid,p_actor uuid,p_expected timestamptz,p_subjects uuid[],p_speakers uuid[])
returns integer language plpgsql security invoker set search_path='' as $fn$
declare c public.production_conductors; r public.production_subjects; n integer:=0;
begin
 if cardinality(p_subjects) not between 1 and 100 or cardinality(p_speakers) not between 2 and 4
 or cardinality(p_subjects)<>(select count(distinct x) from unnest(p_subjects)x)
 or cardinality(p_speakers)<>(select count(distinct x) from unnest(p_speakers)x)
 then raise exception using errcode='23514',message='Sélectionnez des débats et deux à quatre invités distincts.';end if;
 select * into c from public.production_conductors where id=p_edition and archived_at is null for update;
 if not found or c.workflow_state not in ('brouillon','en_construction','modifie') or c.updated_at is distinct from p_expected then raise exception using errcode='23514',message='Le conducteur a changé ou n’est plus modifiable.';end if;
 if exists(select 1 from public.production_subjects where conductor_id=p_edition and archived_at is null and live_state='antenne') then raise exception using errcode='23514',message='Le conducteur est actuellement à l’antenne.';end if;
 if (select count(*) from public.tv_speakers where id=any(p_speakers))<>cardinality(p_speakers) then raise exception using errcode='23514',message='Un invité sélectionné n’existe pas dans le répertoire.';end if;
 for r in select * from public.production_subjects where id=any(p_subjects) and conductor_id=p_edition and archived_at is null for update loop
  if r.subject_type<>'plateau' or r.title not like '[Débat] %' or r.hidden_at is not null or r.actual_started_at is not null or cardinality(r.booked_speaker_ids)>0 then raise exception using errcode='23514',message='Un débat est déjà affecté, masqué ou diffusé. Vérifiez votre sélection.';end if;
  update public.production_subjects set booked_speaker_ids=p_speakers,updated_by=p_actor,updated_at=now() where id=r.id;
  n:=n+1;
 end loop;
 if n<>cardinality(p_subjects) then raise exception using errcode='23514',message='Une séquence n’appartient pas au conducteur.';end if;
 update public.production_conductors set updated_at=now() where id=p_edition;
 return n;
end $fn$;
revoke all on function public.assign_debate_panel(uuid,uuid,timestamptz,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.assign_debate_panel(uuid,uuid,timestamptz,uuid[],uuid[]) to service_role;
