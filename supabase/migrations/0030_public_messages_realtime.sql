-- Apply after 0020 and 0027. Realtime sends only table name, never message content.
begin;
drop trigger if exists tvplus_realtime_invalidate on public.production_public_messages;
create trigger tvplus_realtime_invalidate after insert or update or delete on public.production_public_messages
for each statement execute function public.tvplus_realtime_invalidate();
commit;
