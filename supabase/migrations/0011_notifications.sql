create table if not exists public.editorial_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  notification_type text not null check (notification_type in (
    'conference', 'decision', 'mission', 'task', 'publication', 'system'
  )),
  entity_type text not null check (entity_type in (
    'conference', 'decision', 'mission', 'task', 'publication', 'event', 'system'
  )),
  entity_id uuid,
  title text not null check (char_length(title) between 1 and 180),
  message text not null default '' check (char_length(message) <= 1000),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists editorial_notifications_inbox_idx
  on public.editorial_notifications (user_id, created_at desc)
  where read_at is null;
create index if not exists editorial_notifications_user_history_idx
  on public.editorial_notifications (user_id, created_at desc);

alter table public.editorial_notifications enable row level security;
revoke all on public.editorial_notifications from anon, authenticated;
grant all on public.editorial_notifications to service_role;
grant select on public.editorial_notifications to authenticated;
grant update (read_at) on public.editorial_notifications to authenticated;

drop policy if exists editorial_notifications_read_own on public.editorial_notifications;
create policy editorial_notifications_read_own
  on public.editorial_notifications
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists editorial_notifications_update_own on public.editorial_notifications;
create policy editorial_notifications_update_own
  on public.editorial_notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'editorial_notifications'
  ) then
    alter publication supabase_realtime add table public.editorial_notifications;
  end if;
end
$$;
