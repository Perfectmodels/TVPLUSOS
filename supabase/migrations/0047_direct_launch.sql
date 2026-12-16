-- A saved, non-closed edition can be started directly. No approval prerequisite.
-- Keep the edition status in sync with actual live-state transitions, atomically.
create or replace function public.mark_tv_edition_on_air()
returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if new.live_state='antenne' and old.live_state is distinct from new.live_state then
  update public.production_conductors set workflow_state='transfere_antenne',updated_at=clock_timestamp()
  where id=new.conductor_id and archived_at is null and workflow_state not in ('clos','archive','transfere_antenne');
 end if;
 return new;
end $fn$;
revoke all on function public.mark_tv_edition_on_air() from public,anon,authenticated;
grant execute on function public.mark_tv_edition_on_air() to service_role;
drop trigger if exists mark_tv_edition_on_air on public.production_subjects;
create trigger mark_tv_edition_on_air after update of live_state on public.production_subjects for each row execute function public.mark_tv_edition_on_air();

create or replace function public.start_saved_tv_edition(p_edition uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare e public.production_conductors; s public.production_subjects;
begin
 select * into e from public.production_conductors where id=p_edition and archived_at is null;
 if not found or e.workflow_state in ('clos','archive') then raise exception using errcode='23514',message='Ce conducteur est clôturé, archivé ou introuvable.';end if;
 select * into s from public.production_subjects where conductor_id=p_edition and archived_at is null and live_state='antenne' limit 1;
 if found then return jsonb_build_object('subjectId',s.id,'alreadyLive',true);end if;
 select * into s from public.production_subjects where conductor_id=p_edition and archived_at is null and hidden_at is null and live_state in ('en_attente','pret') order by position,created_at,id limit 1;
 if not found then raise exception using errcode='23514',message='Ajoutez une séquence ou choisissez un conducteur qui n’est pas terminé.';end if;
 -- Reuse the existing atomic take operation; it rechecks concurrency and closed status.
 select * into s from public.take_production_sequence(p_edition,null,s.id,p_actor);
 if s.id is null or s.live_state<>'antenne' then raise exception using errcode='23514',message='Le lancement n’a pas été confirmé.';end if;
 return jsonb_build_object('subjectId',s.id,'alreadyLive',false);
end $fn$;
revoke all on function public.start_saved_tv_edition(uuid,uuid) from public,anon,authenticated;
grant execute on function public.start_saved_tv_edition(uuid,uuid) to service_role;
