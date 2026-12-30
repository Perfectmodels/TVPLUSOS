-- Fiches métier, distinctes des notes RH. Seuls les services AOS autorisés y accèdent.
create table if not exists public.editorial_daily_sheets (
 id uuid primary key default gen_random_uuid(),
 date date not null,
 revision integer not null check (revision > 0),
 entries jsonb not null check(jsonb_typeof(entries)='array'),
 observations text not null default '' check(char_length(observations)<=4000),
 prepared_by uuid references public.profiles(id) on delete set null,
 prepared_by_name text not null,
 prepared_at timestamptz not null default now(),
 validated_by uuid references public.profiles(id) on delete set null,
 validated_by_name text,
 validated_at timestamptz,
 unique(date,revision),
 check((validated_at is null)=(validated_by_name is null))
);
alter table public.editorial_daily_sheets enable row level security;
revoke all on public.editorial_daily_sheets from public,anon,authenticated,service_role;
grant select,insert,update on public.editorial_daily_sheets to service_role;
