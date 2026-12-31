-- Preserve the preparation description and store explicitly validated minutes separately.
alter table public.editorial_conferences
  add column if not exists minutes_text text not null default '' check (char_length(minutes_text) <= 12000),
  add column if not exists minutes_validated_at timestamptz,
  add column if not exists minutes_validated_by uuid references auth.users(id) on delete set null,
  add column if not exists minutes_ai_assisted boolean not null default false;
alter table public.editorial_conferences enable row level security;
revoke all on table public.editorial_conferences from anon, authenticated;
grant select, insert, update on table public.editorial_conferences to service_role;
