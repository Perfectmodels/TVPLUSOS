-- TV+A OS - OpusClip integration. Apply manually in Supabase before enabling the module.
-- API calls and RLS-protected data are accessible only through authenticated server routes.
create table if not exists public.opusclip_projects (
  id uuid primary key default gen_random_uuid(),
  external_project_id text unique,
  source_url text not null,
  title text not null default '',
  status text not null default 'submitting'
    check (status in ('submitting','processing','failed','uncertain')),
  error_note text not null default '',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.opusclip_posts (
  id uuid primary key default gen_random_uuid(),
  request_key uuid not null unique,
  project_id uuid not null references public.opusclip_projects(id) on delete restrict,
  clip_id text not null,
  post_account_id text not null,
  platform text not null,
  title text not null,
  description text not null default '',
  mode text not null check (mode in ('publish','schedule')),
  publish_at timestamptz,
  status text not null default 'dispatching'
    check (status in ('dispatching','submitted','scheduled','cancelled','failed','uncertain')),
  external_schedule_id text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One active publication/schedule per clip and social account to prevent double posting.
create unique index if not exists opusclip_posts_active_target_idx
  on public.opusclip_posts(project_id,clip_id,post_account_id)
  where status in ('dispatching','submitted','scheduled','uncertain');
create index if not exists opusclip_posts_created_idx on public.opusclip_posts(created_at desc);
create index if not exists opusclip_projects_created_idx on public.opusclip_projects(created_at desc);

alter table public.opusclip_projects enable row level security;
alter table public.opusclip_posts enable row level security;
revoke all on public.opusclip_projects from anon,authenticated;
revoke all on public.opusclip_posts from anon,authenticated;
grant all on public.opusclip_projects to service_role;
grant all on public.opusclip_posts to service_role;
