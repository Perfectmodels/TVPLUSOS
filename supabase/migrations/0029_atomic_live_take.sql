-- Atomic take: never finish the current sequence if the next one cannot start.
begin;
create or replace function public.take_production_sequence(p_conductor uuid,p_current uuid,p_next uuid,p_actor uuid)
returns public.production_subjects language plpgsql security invoker set search_path='' as $$
declare current_row public.production_subjects; next_row public.production_subjects;
begin
 if p_current is not null then
  select * into current_row from public.production_subjects where id=p_current and conductor_id=p_conductor and archived_at is null for update;
  if not found or current_row.live_state<>'antenne' then raise exception using errcode='23514',message='Le direct a changé. Actualisez la régie.';end if;
 end if;
 select * into next_row from public.production_subjects where id=p_next and conductor_id=p_conductor and archived_at is null for update;
 if not found or next_row.live_state<>'pret' then raise exception using errcode='23514',message='La prochaine séquence doit être prête.';end if;
 if p_current is not null and next_row.position<=current_row.position then raise exception using errcode='23514',message='La prochaine séquence doit suivre la séquence active.';end if;
 perform id from public.production_conductors where id=p_conductor and archived_at is null for update;
 if not found then raise exception using errcode='23514',message='Conducteur introuvable.';end if;
 if exists(select 1 from public.production_subjects where conductor_id=p_conductor and archived_at is null and live_state='antenne' and (p_current is null or id<>p_current)) then raise exception using errcode='23514',message='Une autre séquence est à l’antenne.';end if;
 if p_current is not null then perform public.advance_production_live_state(p_current,'terminer',p_actor,'Top séquence suivante');end if;
 select * into next_row from public.advance_production_live_state(p_next,'demarrer',p_actor,'Top antenne');
 return next_row;
end $$;
revoke all on function public.take_production_sequence(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.take_production_sequence(uuid,uuid,uuid,uuid) to service_role;
commit;
