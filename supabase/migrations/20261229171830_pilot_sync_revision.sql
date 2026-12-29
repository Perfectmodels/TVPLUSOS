-- Private invalidation marker: contains no business or personal data.
create table if not exists public.tv_pilot_sync_revision (
  singleton boolean primary key default true check (singleton),
  revision uuid not null default gen_random_uuid()
);
insert into public.tv_pilot_sync_revision(singleton) values(true) on conflict(singleton) do nothing;
alter table public.tv_pilot_sync_revision enable row level security;
revoke all on public.tv_pilot_sync_revision from public, anon, authenticated, service_role;
grant select on public.tv_pilot_sync_revision to service_role;

create or replace function public.tv_pilot_touch_revision()
returns trigger language plpgsql security definer
set search_path = ''
as $$
begin
  update public.tv_pilot_sync_revision set revision = pg_catalog.gen_random_uuid() where singleton;
  return null;
end;
$$;
revoke all on function public.tv_pilot_touch_revision() from public, anon, authenticated, service_role;

-- Statement-level triggers minimise overhead; updates are part of the same
-- transaction and roll back together with business records.
do $$
declare tab text;
begin
  foreach tab in array array['tv_pilot_records','tv_pilot_access','tv_pilot_audit','membres','profiles','staff_account_links','pointages','attendance_movements'] loop
    execute format('create trigger tv_pilot_sync_changed after insert or update or delete or truncate on public.%I for each statement execute function public.tv_pilot_touch_revision()',tab);
  end loop;
end;
$$;
