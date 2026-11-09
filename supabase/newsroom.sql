-- Additive setup for the newsroom module. Apply once to the TV Plus OS project.
begin;
create table public.newsroom_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 200),
  kind text not null check (kind in ('reportage','enquete','cabine','article','reel','no_comment','sondage','ca_alors','question_du_jour','quiz')),
  channel text not null check (channel in ('antenne','digital')),
  work_date date not null,
  stage text not null default 'propose' check (stage in ('propose','affecte','terrain','retour_terrain','montage','habillage','publication','publie')),
  proposed_by uuid not null references public.profiles(id),
  proposed_at timestamptz not null default clock_timestamp(),
  assigned_to uuid references public.profiles(id),
  conference_id uuid references public.editorial_conferences(id),
  conductor_id uuid references public.production_conductors(id),
  published_url text not null default '' check (char_length(published_url) <= 2000 and (published_url = '' or published_url ~ '^https?://')),
  published_at timestamptz,
  updated_by uuid not null references public.profiles(id),
  version integer not null default 0,
  check (stage = 'propose' or assigned_to is not null),
  check ((stage = 'publie') = (published_at is not null)),
  check (kind <> 'cabine' or channel = 'antenne')
);
create table public.newsroom_stage_events (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.newsroom_items(id),
  stage text not null,
  actor_id uuid not null references public.profiles(id),
  occurred_at timestamptz not null default clock_timestamp(),
  unique(item_id, stage)
);
create index newsroom_work_date_idx on public.newsroom_items(work_date);
create index newsroom_proposed_at_idx on public.newsroom_items(proposed_at);
create index newsroom_published_at_idx on public.newsroom_items(published_at);
create index newsroom_assignee_idx on public.newsroom_items(assigned_to);
create index newsroom_proposer_idx on public.newsroom_items(proposed_by);
create index newsroom_conference_idx on public.newsroom_items(conference_id);
create index newsroom_conductor_idx on public.newsroom_items(conductor_id);
create index newsroom_updated_by_idx on public.newsroom_items(updated_by);
create index newsroom_event_actor_idx on public.newsroom_stage_events(actor_id);
alter table public.newsroom_items enable row level security;
alter table public.newsroom_stage_events enable row level security;
-- Access is exclusively through authenticated, role-checked Next.js routes.
revoke all on public.newsroom_items, public.newsroom_stage_events from anon, authenticated, service_role;
grant select, insert, update on public.newsroom_items to service_role;
grant select, insert on public.newsroom_stage_events to service_role;
create function public.track_newsroom_stage() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare expected text;
begin
  if TG_OP = 'INSERT' then
    if NEW.stage <> 'propose' then raise exception 'Un sujet doit commencer par une proposition'; end if;
    NEW.proposed_at := clock_timestamp();
    NEW.published_at := null;
    NEW.version := 0;
  else
    if NEW.proposed_by is distinct from OLD.proposed_by or NEW.proposed_at is distinct from OLD.proposed_at then
      raise exception 'La proposition initiale est immuable';
    end if;
    if NEW.stage is distinct from OLD.stage then
      expected := case OLD.stage
        when 'propose' then 'affecte'
        when 'affecte' then case when OLD.kind in ('cabine','article','sondage','ca_alors','question_du_jour','quiz') then 'publication' else 'terrain' end
        when 'terrain' then 'retour_terrain'
        when 'retour_terrain' then 'montage'
        when 'montage' then 'habillage'
        when 'habillage' then 'publication'
        when 'publication' then 'publie' end;
      if expected is null or NEW.stage <> expected then raise exception 'Transition invalide'; end if;
    end if;
    NEW.published_at := case when NEW.stage = 'publie' then coalesce(OLD.published_at, clock_timestamp()) else null end;
    NEW.version := OLD.version + 1;
  end if;
  return NEW;
end $$;
create function public.log_newsroom_stage() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if TG_OP = 'INSERT' or NEW.stage is distinct from OLD.stage then
    insert into public.newsroom_stage_events(item_id, stage, actor_id)
    values (NEW.id, NEW.stage, NEW.updated_by);
  end if;
  return NEW;
end $$;
revoke all on function public.track_newsroom_stage(), public.log_newsroom_stage() from public, anon, authenticated;
grant execute on function public.track_newsroom_stage(), public.log_newsroom_stage() to service_role;
create trigger newsroom_stage_before before insert or update on public.newsroom_items
for each row execute function public.track_newsroom_stage();
create trigger newsroom_stage_after after insert or update on public.newsroom_items
for each row execute function public.log_newsroom_stage();
commit;
