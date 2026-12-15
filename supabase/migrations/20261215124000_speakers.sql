begin;
create table public.tv_speakers (
 id uuid primary key default gen_random_uuid(), legacy_id text unique,
 name text not null check(length(trim(name))>0), occupation text not null default '',
 email text not null default '',phone text not null default ''
);
create table public.tv_speaker_visits (
 legacy_id text primary key, speaker_id uuid not null references public.tv_speakers(id),
 conductor_id uuid references public.production_conductors(id) on delete set null,
 legacy_conductor text,legacy_sequence text, milestones jsonb not null
);
create index tv_visits_speaker on public.tv_speaker_visits(speaker_id);
create index tv_visits_edition on public.tv_speaker_visits(conductor_id);
alter table public.tv_speakers enable row level security;
alter table public.tv_speaker_visits enable row level security;
revoke all on public.tv_speakers,public.tv_speaker_visits from public,anon,authenticated;
grant select,insert on public.tv_speakers to service_role;
grant select on public.tv_speaker_visits to service_role;
alter table public.production_guests add column speaker_id uuid references public.tv_speakers(id),add column conductor_id uuid references public.production_conductors(id) on delete set null;
create index guests_edition_idx on public.production_guests(conductor_id);
create unique index tv_guest_edition_unique on public.production_guests(speaker_id,conductor_id) where archived_at is null and conductor_id is not null;
create unique index tv_guest_manual_unique on public.production_guests(speaker_id,air_date,lower(trim(show_name))) where archived_at is null and conductor_id is null;
create function public.tv_attach_speaker() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.speaker_id is null then
 insert into public.tv_speakers(name,email,phone) values(new.name,coalesce(new.email,''),coalesce(new.phone,'')) returning id into new.speaker_id;
 end if;
 return new;
end $$;
revoke all on function public.tv_attach_speaker() from public,anon,authenticated;
grant execute on function public.tv_attach_speaker() to service_role;
create trigger tv_guest_speaker before insert on public.production_guests for each row execute function public.tv_attach_speaker();
notify pgrst,'reload schema';
commit;