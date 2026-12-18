-- Restart a saved edition as a new antenna run without deleting editorial content or history.
begin;
create or replace function public.restart_saved_tv_edition(p_edition uuid,p_actor uuid,p_expected_event uuid,p_allow_closed boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare e public.production_conductors; s public.production_subjects; first_id uuid; latest_id uuid; t timestamptz; previous_seconds integer; n integer:=0;
begin
 -- Existing live transitions lock sequence rows before the conductor. Use the same lock order.
 perform id from public.production_subjects
 where conductor_id=p_edition and archived_at is null order by position,created_at,id for update;
 select * into e from public.production_conductors where id=p_edition and archived_at is null for update;
 if not found or e.workflow_state='archive' or (e.workflow_state='clos' and not p_allow_closed) then
  raise exception using errcode='23514',message='Conducteur archivé, clôturé ou indisponible.';
 end if;
 select id into latest_id from public.production_live_events where conductor_id=p_edition order by occurred_at desc,id desc limit 1;
 if latest_id is distinct from p_expected_event then
  raise exception using errcode='23514',message='Le direct a changé depuis la confirmation. Actualisez puis réessayez.';
 end if;
 select id into first_id from public.production_subjects where conductor_id=p_edition and archived_at is null and hidden_at is null order by position,created_at,id limit 1;
 if first_id is null then raise exception using errcode='23514',message='Ajoutez au moins une séquence visible avant de relancer.';end if;
 t:=clock_timestamp();
 for s in select * from public.production_subjects where conductor_id=p_edition and archived_at is null and
   (live_state<>'en_attente' or actual_started_at is not null or actual_ended_at is not null or actual_duration_seconds is not null)
   order by position,created_at,id
 loop
  previous_seconds:=case when s.live_state='antenne' and s.actual_started_at is not null then least(86400,greatest(0,floor(extract(epoch from (t-s.actual_started_at)))::integer)) else s.actual_duration_seconds end;
  insert into public.production_live_events(conductor_id,subject_id,action,from_state,to_state,occurred_at,actual_duration_seconds,note,actor_id)
  values(p_edition,s.id,'reinitialiser',s.live_state,'en_attente',t,previous_seconds,'Relance du conducteur — passage précédent conservé dans cet historique.',p_actor);
  update public.production_subjects set live_state='en_attente',actual_started_at=null,actual_ended_at=null,actual_duration_seconds=null,updated_at=t,updated_by=p_actor where id=s.id;
  n:=n+1;
 end loop;
 update public.production_conductors set workflow_state='transfere_antenne',updated_at=t where id=p_edition;
 select * into s from public.take_production_sequence(p_edition,null,first_id,p_actor);
 if s.id is null or s.live_state<>'antenne' then raise exception using errcode='23514',message='La relance n’a pas été confirmée.';end if;
 return jsonb_build_object('subjectId',s.id,'resetCount',n,'alreadyLive',false);
end $fn$;
revoke all on function public.restart_saved_tv_edition(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.restart_saved_tv_edition(uuid,uuid,uuid,boolean) to service_role;
commit;
