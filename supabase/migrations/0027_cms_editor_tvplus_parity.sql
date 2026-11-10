-- TV+A OS CMS: editorial parity with TV+ Afrique article editor.
-- Keep the structured body JSON and workflow; add dedicated article metadata.
alter table public.cms_contents
  add column if not exists byline text not null default 'Rédaction TV+ Afrique',
  add column if not exists source_url text not null default '',
  add column if not exists cover_image_url text not null default '';

comment on column public.cms_contents.byline is 'Displayed editorial author / signature. Separate from authenticated author_id.';
comment on column public.cms_contents.source_url is 'Public original source URL for attribution and editorial traceability.';
comment on column public.cms_contents.cover_image_url is 'Article cover image URL; featured_media_id continues to identify uploaded media when available.';

alter table public.cms_contents
  drop constraint if exists cms_contents_byline_length;
alter table public.cms_contents
  add constraint cms_contents_byline_length check(char_length(byline) <= 200);
alter table public.cms_contents
  drop constraint if exists cms_contents_source_url_length;
alter table public.cms_contents
  add constraint cms_contents_source_url_length check(char_length(source_url) <= 2048);
alter table public.cms_contents
  drop constraint if exists cms_contents_cover_image_url_length;
alter table public.cms_contents
  add constraint cms_contents_cover_image_url_length check(char_length(cover_image_url) <= 2048);

-- Re-use the existing structured body format: a rich HTML article is one
-- { "type": "html", "content": "..." } block, compatible with headless JSON consumers.
-- Existing block-based documents are preserved until explicitly edited.
