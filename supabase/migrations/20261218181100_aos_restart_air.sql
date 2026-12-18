create function public.aos_restart_air(p_edition uuid,p_actor uuid,p_expected_event uuid,p_allow_closed boolean)
returns jsonb language plpgsql set search_path='' as $$
declare result jsonb;
begin
 result:=public.restart_saved_tv_edition(p_edition,p_actor,p_expected_event,p_allow_closed);
 insert into public.aos_auto_air(conductor_id,actor) values(p_edition,p_actor)
 on conflict(conductor_id) do update set enabled=true,actor=excluded.actor,fault=null;
 return result;
end $$;
revoke all on function public.aos_restart_air(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.aos_restart_air(uuid,uuid,uuid,boolean) to service_role;