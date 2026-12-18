-- Add an explicit excused state and register eligible accounts in active general conferences.
-- Existing attendance and historical conferences are preserved.
alter table public.editorial_conference_participants
  drop constraint if exists editorial_conference_participants_attendance_check,
  add constraint editorial_conference_participants_attendance_check
    check (attendance in ('invite','confirme','present','absent','excuse'));

insert into public.editorial_conference_participants (conference_id, profile_id, attendance)
select c.id, p.id, 'invite'
from public.editorial_conferences c
cross join public.profiles p
where c.archived_at is null
  and c.conference_type = 'generale'
  and c.status in ('planifiee','ouverte','en_cours')
  and p.role <> 'en_attente'
  and (p.role_metier in ('journaliste','correspondant') or p.role_metiers && array['journaliste','correspondant']::text[])
on conflict (conference_id, profile_id) do nothing;
