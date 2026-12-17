begin;
create table if not exists public.newsroom_field_messages (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.newsroom_items(id),
 author_id uuid not null references public.profiles(id),
 body text not null check(char_length(trim(body)) between 1 and 2000),
 kind text not null check(kind in ('angle','incident','information','reponse')),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists newsroom_field_messages_item_idx on public.newsroom_field_messages(item_id,created_at);
alter table public.newsroom_field_messages enable row level security;
revoke all on public.newsroom_field_messages from anon,authenticated,public;
grant select,insert on public.newsroom_field_messages to service_role;
create index if not exists newsroom_stage_events_period_idx on public.newsroom_stage_events(stage,occurred_at);
commit;
