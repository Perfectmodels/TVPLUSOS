create table public.aos_comms (
 id uuid primary key default gen_random_uuid(),
 author uuid references auth.users on delete set null,
 sender text not null,
 room text not null check(room in ('general','terrain','studio','alert')),
 body text not null check(length(trim(body)) between 1 and 800),
 title text not null default '' check(length(title)<=120),
 edition text not null default '' check(length(edition)<=100),
 state text not null default 'pending' check(state in ('pending','sent','rejected')),
 reviewer uuid references auth.users on delete set null,
 created_at timestamptz not null default now()
);
alter table public.aos_comms enable row level security;
revoke all on public.aos_comms from public,anon,authenticated;
grant select,insert,update on public.aos_comms to service_role;
create index aos_room_time on public.aos_comms(room,created_at desc);
create index aos_author_time on public.aos_comms(author,created_at desc);
create index aos_reviewer on public.aos_comms(reviewer);
create function public.aos_review_alert(item uuid, actor uuid, approved boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare msg public.aos_comms;
begin
 update public.aos_comms set reviewer=actor,state=case when approved then 'sent' else 'rejected' end
 where id=item and room='alert' and state='pending' returning * into msg;
 if not found then return false; end if;
 if approved then
  insert into public.production_alerts(title,detail,severity,created_by)
  values(msg.title,msg.edition||E'\n'||msg.body,'urgent',actor);
 end if;
 return true;
end $$;
revoke all on function public.aos_review_alert(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.aos_review_alert(uuid,uuid,boolean) to service_role;