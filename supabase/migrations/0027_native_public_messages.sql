begin;
create table if not exists public.production_public_messages (
 id uuid primary key default gen_random_uuid(),
 conductor_id uuid references public.production_conductors(id) on delete set null,
 name text not null default '', recipient text not null default '', body text not null check(char_length(body) between 1 and 4000),
 created_at timestamptz not null default now(), legacy_reference text unique
);
alter table public.production_public_messages enable row level security;
revoke all on public.production_public_messages from anon,authenticated;
grant select,insert,update on public.production_public_messages to service_role;
create index if not exists production_public_messages_conductor_idx on public.production_public_messages(conductor_id,created_at desc);
commit;
