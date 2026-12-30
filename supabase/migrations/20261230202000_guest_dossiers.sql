begin;
alter table public.tv_speakers
 add column organization text not null default '' check(length(organization)<=180),
 add column expertise text not null default '' check(length(expertise)<=300),
 add column biography text not null default '' check(length(biography)<=3000),
 add column city text not null default '' check(length(city)<=120),
 add column portrait_webp text not null default '' check(length(portrait_webp)<=102400),
 add column profile_version uuid not null default gen_random_uuid(),
 add column has_portrait boolean generated always as (portrait_webp<>'') stored;
grant update(organization,expertise,biography,city,portrait_webp,profile_version) on public.tv_speakers to service_role;
revoke all on public.tv_speakers from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
