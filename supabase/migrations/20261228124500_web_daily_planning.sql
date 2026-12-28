-- Service-role only. Every API request checks a real authenticated profile and role restrictions.
create table if not exists public.web_daily_plans (
 date date primary key,
 revision integer not null default 1 check (revision > 0),
 template_version integer not null default 1,
 entries jsonb not null default '{}'::jsonb check (jsonb_typeof(entries) = 'object'),
 observations text not null default '' check (char_length(observations) <= 4000),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_by_name text,
 updated_at timestamptz not null default now()
);
create table if not exists public.web_daily_reports (
 id uuid primary key default gen_random_uuid(),
 date date not null references public.web_daily_plans(date),
 revision integer not null check (revision > 0),
 entries jsonb not null check (jsonb_typeof(entries) = 'object'),
 slots jsonb not null check (jsonb_typeof(slots) = 'array'),
 observations text not null default '' check (char_length(observations) <= 4000),
 submitted_by uuid references public.profiles(id) on delete set null,
 submitted_by_name text not null,
 submitted_at timestamptz not null default now(),
 unique(date, revision)
);
alter table public.web_daily_plans enable row level security;
alter table public.web_daily_reports enable row level security;
revoke all on public.web_daily_plans, public.web_daily_reports from public, anon, authenticated, service_role;
grant select, insert, update on public.web_daily_plans to service_role;
grant select, insert on public.web_daily_reports to service_role;
