begin;
create table public.administrative_visits(
 id uuid primary key default gen_random_uuid(),
 visit_day date not null,
 visitor_name text not null check(length(trim(visitor_name)) between 2 and 120),
 organization text not null default '' check(length(organization)<=160),
 purpose text not null check(length(trim(purpose)) between 2 and 300),
 host_member_id uuid references public.membres(id) on delete set null,
 host_name text not null check(length(trim(host_name)) between 1 and 160),
 appointment_time time,
 status text not null check(status in ('planned','present','departed','cancelled')),
 created_at timestamptz not null default now(),
 created_by uuid not null,
 arrived_at timestamptz,
 arrived_by uuid,
 departed_at timestamptz,
 departed_by uuid,
 cancelled_at timestamptz,
 cancelled_by uuid,
 check((status in ('planned','cancelled') and arrived_at is null and departed_at is null) or
       (status='present' and arrived_at is not null and departed_at is null) or
       (status='departed' and arrived_at is not null and departed_at>=arrived_at)),
 check((arrived_at is null)=(arrived_by is null)),
 check((departed_at is null)=(departed_by is null)),
 check((cancelled_at is null)=(cancelled_by is null)),
 check((status='cancelled')=(cancelled_at is not null))
);
create index administrative_visits_day_idx on public.administrative_visits(visit_day,status);
alter table public.administrative_visits enable row level security;
revoke all on public.administrative_visits from public,anon,authenticated;
grant select,insert,update on public.administrative_visits to service_role;
notify pgrst,'reload schema';
commit;
