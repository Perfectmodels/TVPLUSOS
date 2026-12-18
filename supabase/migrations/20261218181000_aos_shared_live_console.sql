create table public.aos_auto_air(
 conductor_id uuid primary key references public.production_conductors on delete cascade,
 actor uuid not null references auth.users on delete cascade,
 enabled boolean not null default true,
 fault text
);
alter table public.aos_auto_air enable row level security;
revoke all on public.aos_auto_air from public,anon,authenticated;
grant select,insert,update on public.aos_auto_air to service_role;
create index aos_auto_actor on public.aos_auto_air(actor);
alter table public.production_alerts add column conductor_id uuid references public.production_conductors on delete cascade;
create index aos_alert_air on public.production_alerts(conductor_id,status);

create function public.aos_begin_air(p_edition uuid,p_actor uuid) returns jsonb
language plpgsql set search_path='' as $$
declare result jsonb;
begin
 result:=public.start_saved_tv_edition(p_edition,p_actor);
 if not (result->>'alreadyLive')::boolean then
 insert into public.aos_auto_air(conductor_id,actor) values(p_edition,p_actor)
 on conflict(conductor_id) do update set enabled=true,actor=excluded.actor,fault=null;
 end if;
 return result;
end $$;
create function public.aos_air_tick(only_id uuid default null) returns void
language plpgsql set search_path='' as $$
declare rec record; nxt uuid;
begin
 for rec in select a.conductor_id,a.actor,s.id,s.position
 from public.aos_auto_air a join public.production_conductors c on c.id=a.conductor_id
 left join public.production_subjects s on s.conductor_id=c.id and s.live_state='antenne' and s.archived_at is null
 where a.enabled and (only_id is null or a.conductor_id=only_id)
 and (s.id is null or
 s.actual_started_at+greatest(1,s.duration_seconds)*interval '1 second'<=clock_timestamp())
 and c.archived_at is null and c.workflow_state not in ('clos','archive')
 for update of a skip locked
 loop
 begin
 if rec.id is null then
 update public.aos_auto_air set enabled=false where conductor_id=rec.conductor_id;
 continue;
 end if;
 select id into nxt from public.production_subjects where conductor_id=rec.conductor_id
 and position>rec.position and archived_at is null and hidden_at is null and live_state in ('pret','en_attente')
 order by position,created_at,id limit 1;
 if nxt is not null then
 perform public.take_production_sequence(rec.conductor_id,rec.id,nxt,rec.actor);
 else
 perform public.advance_production_live_state(rec.id,'terminer',rec.actor,'Fin du conducteur');
 update public.aos_auto_air set enabled=false where conductor_id=rec.conductor_id;
 end if;
 exception when others then
 update public.aos_auto_air set enabled=false,fault=sqlstate where conductor_id=rec.conductor_id;
 end;
 end loop;
end $$;
revoke all on function public.aos_begin_air(uuid,uuid),public.aos_air_tick(uuid) from public,anon,authenticated;
grant execute on function public.aos_begin_air(uuid,uuid) to service_role;
select cron.schedule('aos-air-tick','1 second','select public.aos_air_tick()');
alter table public.aos_comms add column conductor_id uuid references public.production_conductors on delete cascade;
create index aos_comms_air on public.aos_comms(conductor_id,state);
create or replace function public.aos_review_alert(item uuid, actor uuid, approved boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare msg public.aos_comms;
begin
 update public.aos_comms set reviewer=actor,state=case when approved then 'sent' else 'rejected' end
 where id=item and room='alert' and state='pending' returning * into msg;
 if not found then return false; end if;
 if approved then
  insert into public.production_alerts(title,detail,severity,created_by,conductor_id)
  values(msg.title,msg.edition||E'\n'||msg.body,'urgent',actor,msg.conductor_id);
 end if;
 return true;
end $$;
revoke all on function public.aos_review_alert(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.aos_review_alert(uuid,uuid,boolean) to service_role;