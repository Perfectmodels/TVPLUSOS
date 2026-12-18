create or replace function public.read_tv_audience(p_edition uuid,p_list boolean)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select jsonb_build_object(
 'messages',coalesce((select jsonb_agg(m order by m.created_at desc,m.id) from (
 select id,name,recipient,body,created_at from public.production_public_messages
 where p_edition is null or conductor_id=p_edition order by created_at desc,id limit 100
 ) m),'[]'::jsonb),
 'messageCount',(select count(*) from public.production_public_messages where p_edition is null or conductor_id=p_edition),
 'editions',case when p_list then coalesce((select jsonb_agg(e order by e.air_date desc,e.id) from (
 select id,name,air_date from public.production_conductors where archived_at is null
 order by (id=p_edition) desc,air_date desc,id limit 100
 ) e),'[]'::jsonb) else '[]'::jsonb end);
$$;
revoke all on function public.read_tv_audience(uuid,boolean) from public,anon,authenticated;
grant execute on function public.read_tv_audience(uuid,boolean) to service_role;
