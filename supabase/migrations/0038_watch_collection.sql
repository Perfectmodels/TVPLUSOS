begin;
alter table public.editorial_watch_items add column if not exists ingest_key text;
alter table public.editorial_watch_items add column if not exists source_label text not null default '';
alter table public.editorial_watch_items add column if not exists published_at timestamptz;
create unique index if not exists editorial_watch_ingest_unique on public.editorial_watch_items(ingest_key);
create table if not exists public.watch_collection_state(
 id integer primary key check(id=1),
 secret text not null default (gen_random_uuid()::text||gen_random_uuid()::text),
 last_started_at timestamptz,
 last_finished_at timestamptz,
 last_result jsonb not null default '{}'::jsonb
);
insert into public.watch_collection_state(id) values(1) on conflict do nothing;
alter table public.watch_collection_state enable row level security;
revoke all on public.watch_collection_state from public,anon,authenticated;
grant select,update on public.watch_collection_state to service_role;
create or replace function public.claim_watch_collection(p_secret text)
returns boolean language plpgsql security invoker set search_path='' as $fn$
begin
 update public.watch_collection_state set last_started_at=now() where id=1 and secret=p_secret and (last_started_at is null or last_started_at<now()-interval '10 minutes');
 return found;
end $fn$;
revoke all on function public.claim_watch_collection(text) from public,anon,authenticated;
grant execute on function public.claim_watch_collection(text) to service_role;
commit;