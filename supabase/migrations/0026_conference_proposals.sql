-- Requires supabase/newsroom.sql and migration 0008 to be installed.
-- Additive: no historical attendance or decision time is fabricated.
begin;
alter table public.editorial_conference_participants add column if not exists present_at timestamptz;
create or replace function public.timestamp_conference_attendance() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.present_at:=case when new.attendance='present' then clock_timestamp() else null end;
  elsif new.attendance is distinct from old.attendance then
    new.present_at:=case when new.attendance='present' then clock_timestamp() else null end;
  else
    new.present_at:=old.present_at;
  end if;
  return new;
end $$;
drop trigger if exists conference_attendance_clock on public.editorial_conference_participants;
create trigger conference_attendance_clock before insert or update on public.editorial_conference_participants
for each row execute function public.timestamp_conference_attendance();
revoke all on function public.timestamp_conference_attendance() from public,anon,authenticated;
grant execute on function public.timestamp_conference_attendance() to service_role;

alter table public.newsroom_items
  add column if not exists proposal_angle text not null default '' check(char_length(proposal_angle)<=2000),
  add column if not exists proposal_examples text not null default '' check(char_length(proposal_examples)<=4000),
  add column if not exists decision_status text not null default 'a_arbitrer' check(decision_status in ('a_arbitrer','validee','idee')),
  add column if not exists decision_at timestamptz,
  add column if not exists decision_by uuid references public.profiles(id);
-- Existing assigned work was effectively accepted; leave its decision time unknown.
-- Temporarily disable the existing version trigger only for the backfill inside this transaction.
alter table public.newsroom_items disable trigger newsroom_stage_before;
update public.newsroom_items set decision_status='validee' where stage<>'propose' and decision_status='a_arbitrer';
alter table public.newsroom_items enable trigger newsroom_stage_before;
alter table public.newsroom_items drop constraint if exists newsroom_decision_stage_check;
alter table public.newsroom_items add constraint newsroom_decision_stage_check
  check ((stage='propose' and decision_status in ('a_arbitrer','idee')) or (stage<>'propose' and decision_status='validee'));
create or replace function public.timestamp_newsroom_decision() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.decision_status:='a_arbitrer';new.decision_at:=null;new.decision_by:=null;
  else
    if new.stage<>'propose' then new.decision_status:='validee';end if;
    if new.decision_status is distinct from old.decision_status then
      new.decision_at:=clock_timestamp();new.decision_by:=new.updated_by;
    else
      new.decision_at:=old.decision_at;new.decision_by:=old.decision_by;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists newsroom_decision_clock on public.newsroom_items;
create trigger newsroom_decision_clock before insert or update on public.newsroom_items
for each row execute function public.timestamp_newsroom_decision();
revoke all on function public.timestamp_newsroom_decision() from public,anon,authenticated;
grant execute on function public.timestamp_newsroom_decision() to service_role;
create index if not exists newsroom_conference_decision_idx on public.newsroom_items(conference_id,decision_status,proposed_by);
commit;
