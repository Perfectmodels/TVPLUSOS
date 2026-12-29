-- Additive, non-destructive: retain a hidden sequence, prevent it from ever going on air.
-- Run in an isolated migration test first; constraint fails safely if legacy data is inconsistent.
begin;
alter table public.production_subjects add constraint aos_hidden_not_on_air check (hidden_at is null or live_state <> 'antenne');
create or replace function public.set_tv_sequence_hidden(
  p_edition uuid,p_subject uuid,p_hidden boolean,p_expected timestamptz,p_actor uuid
) returns public.production_subjects language plpgsql security invoker set search_path='' as $$
declare s public.production_subjects; edition_state text;
begin
 if p_hidden is null or p_expected is null or p_actor is null then
   raise exception using errcode='23514',message='Demande incomplète.';
 end if;
 -- Same subject → edition lock ordering as the live state routines.
 select * into s from public.production_subjects
   where id=p_subject and conductor_id=p_edition and archived_at is null for update;
 if not found then raise exception using errcode='P0002',message='Séquence introuvable.'; end if;
 select workflow_state into edition_state from public.production_conductors
   where id=p_edition and archived_at is null for update;
 if not found then raise exception using errcode='P0002',message='Conducteur introuvable.'; end if;
 if edition_state not in ('brouillon','en_construction','modifie','a_valider','valide','transfere_antenne')
   or s.live_state not in ('en_attente','pret') or s.updated_at is distinct from p_expected then
   raise exception using errcode='23514',message='Séquence déjà diffusée, à l’antenne, verrouillée ou modifiée.';
 end if;
 if (s.hidden_at is not null)=p_hidden then return s; end if;
 update public.production_subjects set hidden_at=case when p_hidden then clock_timestamp() else null end,updated_by=p_actor,updated_at=clock_timestamp()
 where id=s.id returning * into s;
 -- Invalidate competing edition approval/reorder operations and keep a stable revision.
 update public.production_conductors set updated_at=clock_timestamp() where id=p_edition;
 return s;
end $$;
revoke all on function public.set_tv_sequence_hidden(uuid,uuid,boolean,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.set_tv_sequence_hidden(uuid,uuid,boolean,timestamptz,uuid) to service_role;
commit;
