-- TV+A OS Headless CMS: structured editorial content with versioning and publishing.

create table if not exists public.cms_content_types (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 80),
  label text not null check (char_length(label) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  fields jsonb not null default '[]'::jsonb check (jsonb_typeof(fields) = 'array'),
  created_at timestamptz not null default now()
);

insert into public.cms_content_types (key, label, description, fields) values
  ('article', 'Article', 'Article journalistique standard avec titre, chapô, corps et médias.', '["title","slug","excerpt","body","category","tags","featured_image","seo_title","seo_description"]'::jsonb),
  ('brief', 'Brief', 'Information courte et synthétique.', '["title","slug","excerpt","body","category","tags"]'::jsonb),
  ('chronique', 'Chronique', 'Texte d’opinion ou d’analyse signé.', '["title","slug","excerpt","body","category","tags","featured_image","seo_title","seo_description"]'::jsonb),
  ('interview', 'Interview', 'Entretien avec questions et réponses.', '["title","slug","excerpt","body","category","tags","featured_image","interviewee","seo_title","seo_description"]'::jsonb),
  ('reportage', 'Reportage', 'Reportage long avec sections et médias.', '["title","slug","excerpt","body","category","tags","featured_image","location","seo_title","seo_description"]'::jsonb),
  ('tribune', 'Tribune', 'Tribune libre signée.', '["title","slug","excerpt","body","category","tags","featured_image","seo_title","seo_description"]'::jsonb)
on conflict (key) do nothing;

create table if not exists public.cms_categories (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 80),
  label text not null check (char_length(label) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  parent_id uuid references public.cms_categories (id) on delete set null,
  created_at timestamptz not null default now()
);

insert into public.cms_categories (key, label, description) values
  ('politique', 'Politique', 'Actualité politique'),
  ('economie', 'Économie', 'Économie et finances'),
  ('societe', 'Société', 'Société et culture'),
  ('international', 'International', 'Actualité internationale'),
  ('sport', 'Sport', 'Sport et loisirs'),
  ('culture', 'Culture', 'Culture et arts'),
  ('technologie', 'Technologie', 'Technologie et innovation'),
  ('environnement', 'Environnement', 'Environnement et climat')
on conflict (key) do nothing;

create table if not exists public.cms_tags (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 80),
  label text not null check (char_length(label) between 1 and 120),
  created_at timestamptz not null default now()
);

create table if not exists public.cms_media (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  media_type text not null check (media_type in ('image', 'video', 'audio', 'document', 'embed')),
  url text not null check (char_length(url) between 1 and 2048),
  thumbnail_url text not null default '' check (char_length(thumbnail_url) <= 2048),
  alt_text text not null default '' check (char_length(alt_text) <= 500),
  caption text not null default '' check (char_length(caption) <= 1000),
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  rights text not null default '' check (char_length(rights) <= 2000),
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists cms_media_type_idx on public.cms_media (media_type, created_at desc);

create table if not exists public.cms_contents (
  id uuid primary key default gen_random_uuid(),
  content_type text not null references public.cms_content_types (key) on delete restrict,
  title text not null check (char_length(title) between 1 and 300),
  slug text not null check (char_length(slug) between 1 and 200),
  excerpt text not null default '' check (char_length(excerpt) <= 500),
  body jsonb not null default '[]'::jsonb check (jsonb_typeof(body) = 'array'),
  category_id uuid references public.cms_categories (id) on delete set null,
  featured_media_id uuid references public.cms_media (id) on delete set null,
  status text not null default 'brouillon' check (status in (
    'brouillon', 'en_redaction', 'a_valider', 'validee', 'programmee', 'publiee', 'refusee', 'archivee'
  )),
  author_id uuid references auth.users (id) on delete set null,
  editor_id uuid references auth.users (id) on delete set null,
  seo_title text not null default '' check (char_length(seo_title) <= 200),
  seo_description text not null default '' check (char_length(seo_description) <= 300),
  seo_keywords text[] not null default '{}',
  scheduled_at timestamptz,
  published_at timestamptz,
  version integer not null default 1 check (version > 0),
  is_featured boolean not null default false,
  reading_time_minutes integer check (reading_time_minutes is null or reading_time_minutes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (slug, content_type)
);

create index if not exists cms_contents_status_type_idx on public.cms_contents (status, content_type, updated_at desc);
create index if not exists cms_contents_author_idx on public.cms_contents (author_id, status);
create index if not exists cms_contents_category_idx on public.cms_contents (category_id, status);
create index if not exists cms_contents_featured_idx on public.cms_contents (is_featured, published_at desc) where status = 'publiee';
create index if not exists cms_contents_slug_idx on public.cms_contents (slug);

create table if not exists public.cms_content_tags (
  content_id uuid not null references public.cms_contents (id) on delete cascade,
  tag_id uuid not null references public.cms_tags (id) on delete cascade,
  primary key (content_id, tag_id)
);

create index if not exists cms_content_tags_tag_idx on public.cms_content_tags (tag_id, content_id);

create table if not exists public.cms_content_versions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.cms_contents (id) on delete cascade,
  version integer not null check (version > 0),
  title text not null,
  excerpt text not null default '',
  body jsonb not null default '[]'::jsonb check (jsonb_typeof(body) = 'array'),
  seo_title text not null default '',
  seo_description text not null default '',
  seo_keywords text[] not null default '{}',
  status text not null,
  changed_by uuid references auth.users (id) on delete set null,
  change_note text not null default '' check (char_length(change_note) <= 500),
  created_at timestamptz not null default now(),
  unique (content_id, version)
);

create index if not exists cms_content_versions_content_idx on public.cms_content_versions (content_id, version desc);

create or replace function public.set_cms_content_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists cms_contents_updated_at on public.cms_contents;
create trigger cms_contents_updated_at
  before update on public.cms_contents
  for each row execute function public.set_cms_content_updated_at();

alter table public.cms_content_types enable row level security;
alter table public.cms_categories enable row level security;
alter table public.cms_tags enable row level security;
alter table public.cms_media enable row level security;
alter table public.cms_contents enable row level security;
alter table public.cms_content_tags enable row level security;
alter table public.cms_content_versions enable row level security;

revoke all on public.cms_content_types from anon, authenticated;
revoke all on public.cms_categories from anon, authenticated;
revoke all on public.cms_tags from anon, authenticated;
revoke all on public.cms_media from anon, authenticated;
revoke all on public.cms_contents from anon, authenticated;
revoke all on public.cms_content_tags from anon, authenticated;
revoke all on public.cms_content_versions from anon, authenticated;

grant all on public.cms_content_types to service_role;
grant all on public.cms_categories to service_role;
grant all on public.cms_tags to service_role;
grant all on public.cms_media to service_role;
grant all on public.cms_contents to service_role;
grant all on public.cms_content_tags to service_role;
grant all on public.cms_content_versions to service_role;
