alter table public.production_subjects
  add column if not exists editorial_event_id uuid
  references public.editorial_events (id) on delete set null;

create index if not exists production_subjects_editorial_event_idx
  on public.production_subjects (editorial_event_id)
  where editorial_event_id is not null and archived_at is null;

alter table public.editorial_activity
  drop constraint if exists editorial_activity_entity_type_check;
alter table public.editorial_activity
  add constraint editorial_activity_entity_type_check
  check (entity_type in ('source', 'watch_item', 'verification', 'event', 'subject'));

create or replace function public.audit_editorial_subject()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  event_action text;
  actor uuid;
begin
  if tg_op = 'INSERT' then
    event_action := 'create';
    actor := new.created_by;
  else
    event_action := case
      when old.archived_at is null and new.archived_at is not null then 'archive'
      else 'update'
    end;
    actor := new.updated_by;
  end if;

  insert into public.editorial_activity (actor_id, entity_type, entity_id, action, summary)
  values (
    actor,
    'subject',
    new.id,
    event_action,
    case event_action
      when 'create' then 'Création du sujet : ' || new.title
      when 'archive' then 'Archivage du sujet : ' || new.title
      else 'Mise à jour du sujet : ' || new.title
    end
  );

  return new;
end;
$$;

drop trigger if exists production_subject_editorial_audit on public.production_subjects;
create trigger production_subject_editorial_audit
  after insert or update on public.production_subjects
  for each row execute function public.audit_editorial_subject();
