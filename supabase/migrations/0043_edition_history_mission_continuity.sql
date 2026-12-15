-- Immutable checkpoints and mission/decision continuity. Apply only at release.
create or replace function public.capture_tv_conductor_version(p_edition uuid,p_actor uuid,p_note text)
returns public.production_conductor_versions language plpgsql security invoker set search_path='' as $fn$
declare c public.production_conductors; v public.production_conductor_versions; n integer; snap jsonb;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role<>'en_attente') then raise exception using errcode='42501',message='Compte actif requis.'; end if;
 if p_note is null or char_length(trim(p_note)) not between 1 and 300 then raise exception using errcode='23514',message='Motif de version obligatoire.';end if;
 select * into c from public.production_conductors where id=p_edition for update;
 if not found then raise exception using errcode='23514',message='Conducteur introuvable.';end if;
 select coalesce(max(version_number),0)+1 into n from public.production_conductor_versions where conductor_id=p_edition;
 n:=greatest(n,c.active_version);
 select jsonb_build_object('conductor',to_jsonb(c)||jsonb_build_object('active_version',n),'subjects',coalesce(jsonb_agg(to_jsonb(s) order by s.position,s.id) filter(where s.id is not null),'[]'::jsonb)) into snap
 from public.production_subjects s where s.conductor_id=p_edition and s.archived_at is null;
 insert into public.production_conductor_versions(conductor_id,version_number,snapshot,change_note,created_by) values(p_edition,n,snap,trim(p_note),p_actor) returning * into v;
 update public.production_conductors set active_version=n where id=p_edition;
 return v;
end $fn$;
revoke all on function public.capture_tv_conductor_version(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.capture_tv_conductor_version(uuid,uuid,text) to service_role;
create or replace function public.transition_tv_edition_versioned(p_edition uuid,p_actor uuid,p_expected timestamptz,p_action text)
returns public.production_conductors language plpgsql security invoker set search_path='' as $fn$
declare c public.production_conductors; target text; allowed text[];
begin
 case p_action
 when 'submit' then target:='a_valider'; allowed:=array['brouillon','en_construction','modifie'];
 when 'approve' then target:='valide';allowed:=array['a_valider'];
 when 'returnDraft' then target:='modifie';allowed:=array['a_valider','valide'];
 when 'close' then target:='clos';allowed:=array['valide','transfere_antenne'];
 when 'archive' then target:='archive';allowed:=array['clos'];
 when 'restore' then target:='clos';allowed:=array['archive'];
 else raise exception using errcode='23514',message='Action inconnue.';end case;
 select * into c from public.production_conductors where id=p_edition for update;
 if not found or c.updated_at is distinct from p_expected or not(c.workflow_state=any(allowed)) or (c.archived_at is not null and p_action<>'restore') then raise exception using errcode='23514',message='Édition modifiée ou transition impossible.';end if;
 if exists(select 1 from public.production_subjects where conductor_id=p_edition and archived_at is null and live_state='antenne') then raise exception using errcode='23514',message='Une séquence est en cours d’antenne.';end if;
 if p_action in ('submit','approve') and not exists(select 1 from public.production_subjects where conductor_id=p_edition and archived_at is null) then raise exception using errcode='23514',message='Le conducteur ne contient aucune séquence.';end if;
 update public.production_conductors set workflow_state=target,updated_at=now(),
 approved_at=case when target='valide' then now() when target='modifie' then null else approved_at end,
 approved_by=case when target='valide' then p_actor when target='modifie' then null else approved_by end,
 archived_at=case when target='archive' then now() when target='clos' then null else archived_at end
 where id=p_edition returning * into c;
 perform public.capture_tv_conductor_version(p_edition,p_actor,case p_action when 'submit' then 'Soumission à validation' when 'approve' then 'Validation du conducteur' when 'returnDraft' then 'Retour en rédaction' when 'close' then 'Clôture' when 'archive' then 'Archivage' else 'Restauration de l’archive' end);
 select * into c from public.production_conductors where id=p_edition;
 return c;
end $fn$;
revoke all on function public.transition_tv_edition_versioned(uuid,uuid,timestamptz,text) from public,anon,authenticated;
grant execute on function public.transition_tv_edition_versioned(uuid,uuid,timestamptz,text) to service_role;
alter table public.production_conductor_versions enable row level security;
revoke all on public.production_conductor_versions from public,anon,authenticated;
grant select,insert on public.production_conductor_versions to service_role;
create index if not exists editorial_missions_subject_idx on public.editorial_missions(subject_id) where archived_at is null;
create index if not exists editorial_archives_subject_idx on public.editorial_archives(subject_id) where archived_at is null;
create or replace function public.sync_decision_from_mission() returns trigger language plpgsql security invoker set search_path='' as $fn$
begin
 if new.decision_id is null or new.archived_at is not null then return new;end if;
 if new.status='validee' then
  update public.editorial_decisions set status='executee',updated_by=new.updated_by where id=new.decision_id and status in ('a_executer','en_cours') and archived_at is null;
 elsif tg_op='INSERT' then
  update public.editorial_decisions set status='en_cours',updated_by=new.updated_by where id=new.decision_id and status='a_executer' and archived_at is null;
 end if;
 return new;
end $fn$;
revoke all on function public.sync_decision_from_mission() from public,anon,authenticated;
grant execute on function public.sync_decision_from_mission() to service_role;
drop trigger if exists sync_decision_from_mission on public.editorial_missions;
create trigger sync_decision_from_mission after insert or update of status on public.editorial_missions for each row execute function public.sync_decision_from_mission();
