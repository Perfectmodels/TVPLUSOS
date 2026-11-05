-- Evaluate auth helpers once per statement instead of once per row.
drop policy if exists profiles_lecture_propre on public.profiles;
drop policy if exists profiles_lecture_admin on public.profiles;
create policy profiles_lecture_auth on public.profiles
  for select to authenticated
  using (
    id = (select auth.uid())
    or (select tvplus_private.role_courant()) = 'admin'
  );

drop policy if exists editorial_notifications_read_own on public.editorial_notifications;
create policy editorial_notifications_read_own
  on public.editorial_notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists editorial_notifications_update_own on public.editorial_notifications;
create policy editorial_notifications_update_own
  on public.editorial_notifications
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The old FOR ALL write policy also applied to SELECT and overlapped membres_lecture.
drop policy if exists membres_ecriture on public.membres;
drop policy if exists membres_insertion on public.membres;
drop policy if exists membres_modification on public.membres;
drop policy if exists membres_suppression on public.membres;
create policy membres_insertion on public.membres
  for insert to authenticated
  with check ((select tvplus_private.role_courant()) in ('admin', 'rh'));
create policy membres_modification on public.membres
  for update to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh'))
  with check ((select tvplus_private.role_courant()) in ('admin', 'rh'));
create policy membres_suppression on public.membres
  for delete to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh'));

drop policy if exists membres_lecture on public.membres;
create policy membres_lecture on public.membres
  for select to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh', 'pointeur'));

drop policy if exists pointages_lecture on public.pointages;
create policy pointages_lecture on public.pointages
  for select to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh', 'pointeur'));
drop policy if exists pointages_ecriture on public.pointages;
create policy pointages_ecriture on public.pointages
  for insert to authenticated
  with check ((select tvplus_private.role_courant()) in ('admin', 'rh', 'pointeur'));
drop policy if exists pointages_modification on public.pointages;
create policy pointages_modification on public.pointages
  for update to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh', 'pointeur'))
  with check ((select tvplus_private.role_courant()) in ('admin', 'rh', 'pointeur'));
drop policy if exists pointages_suppression on public.pointages;
create policy pointages_suppression on public.pointages
  for delete to authenticated
  using ((select tvplus_private.role_courant()) in ('admin', 'rh'));

-- Cover the foreign-key columns used for joins and referenced-row maintenance.
create index if not exists activity_log_actor_id_idx on public.activity_log (actor_id);
create index if not exists editorial_activity_actor_id_idx on public.editorial_activity (actor_id);

create index if not exists editorial_archives_created_by_idx on public.editorial_archives (created_by);
create index if not exists editorial_archives_event_id_idx on public.editorial_archives (event_id);
create index if not exists editorial_archives_indexed_by_idx on public.editorial_archives (indexed_by);
create index if not exists editorial_archives_publication_id_idx on public.editorial_archives (publication_id);
create index if not exists editorial_archives_subject_id_idx on public.editorial_archives (subject_id);

create index if not exists editorial_conference_events_event_id_idx on public.editorial_conference_events (event_id);
create index if not exists editorial_conferences_created_by_idx on public.editorial_conferences (created_by);
create index if not exists editorial_conferences_moderator_id_idx on public.editorial_conferences (moderator_id);
create index if not exists editorial_conferences_updated_by_idx on public.editorial_conferences (updated_by);

create index if not exists editorial_decisions_conference_id_idx on public.editorial_decisions (conference_id);
create index if not exists editorial_decisions_created_by_idx on public.editorial_decisions (created_by);
create index if not exists editorial_decisions_updated_by_idx on public.editorial_decisions (updated_by);
create index if not exists editorial_decisions_watch_item_id_idx on public.editorial_decisions (watch_item_id);

create index if not exists editorial_events_created_by_idx on public.editorial_events (created_by);
create index if not exists editorial_events_updated_by_idx on public.editorial_events (updated_by);

create index if not exists editorial_missions_created_by_idx on public.editorial_missions (created_by);
create index if not exists editorial_missions_event_id_idx on public.editorial_missions (event_id);
create index if not exists editorial_missions_subject_id_idx on public.editorial_missions (subject_id);
create index if not exists editorial_missions_updated_by_idx on public.editorial_missions (updated_by);

create index if not exists editorial_notifications_created_by_idx on public.editorial_notifications (created_by);

create index if not exists editorial_publications_created_by_idx on public.editorial_publications (created_by);
create index if not exists editorial_publications_updated_by_idx on public.editorial_publications (updated_by);
create index if not exists editorial_publications_validated_by_idx on public.editorial_publications (validated_by);

create index if not exists editorial_sources_created_by_idx on public.editorial_sources (created_by);
create index if not exists editorial_sources_updated_by_idx on public.editorial_sources (updated_by);

create index if not exists editorial_tasks_created_by_idx on public.editorial_tasks (created_by);
create index if not exists editorial_tasks_updated_by_idx on public.editorial_tasks (updated_by);

create index if not exists editorial_verifications_verified_by_idx on public.editorial_verifications (verified_by);

create index if not exists editorial_watch_items_assigned_to_idx on public.editorial_watch_items (assigned_to);
create index if not exists editorial_watch_items_created_by_idx on public.editorial_watch_items (created_by);
create index if not exists editorial_watch_items_updated_by_idx on public.editorial_watch_items (updated_by);

create index if not exists production_alerts_created_by_idx on public.production_alerts (created_by);
create index if not exists production_conductors_created_by_idx on public.production_conductors (created_by);
create index if not exists production_guest_scans_scanned_by_idx on public.production_guest_scans (scanned_by);
create index if not exists production_guests_invited_by_idx on public.production_guests (invited_by);
create index if not exists production_subjects_created_by_idx on public.production_subjects (created_by);
create index if not exists production_subjects_updated_by_idx on public.production_subjects (updated_by);
create index if not exists profiles_modified_by_idx on public.profiles (modified_by);
create index if not exists workspace_items_assigned_to_idx on public.workspace_items (assigned_to);
create index if not exists workspace_items_created_by_idx on public.workspace_items (created_by);
create index if not exists workspace_items_updated_by_idx on public.workspace_items (updated_by);
