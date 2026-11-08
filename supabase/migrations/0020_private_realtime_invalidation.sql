-- Private, payload-free invalidation events: clients refetch via authorized APIs.
create or replace function public.tvplus_realtime_invalidate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('module', TG_TABLE_NAME, 'at', clock_timestamp()),
    'changed',
    'tvplus:updates',
    true
  );
  return null;
end;
$$;
revoke all on function public.tvplus_realtime_invalidate() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array[
    'production_subjects','production_conductors','production_guests',
    'production_alerts','editorial_watch_items','editorial_events',
    'editorial_tasks','editorial_missions','editorial_publications',
    'cms_contents','editorial_notifications'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists tvplus_realtime_invalidate on public.%I',t);
      execute format('create trigger tvplus_realtime_invalidate after insert or update or delete on public.%I for each statement execute function public.tvplus_realtime_invalidate()',t);
    end if;
  end loop;
end $$;
drop policy if exists tvplus_private_updates_read on realtime.messages;
create policy tvplus_private_updates_read on realtime.messages for select to authenticated
using (
  realtime.topic() = 'tvplus:updates'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role <> 'en_attente'
  )
);