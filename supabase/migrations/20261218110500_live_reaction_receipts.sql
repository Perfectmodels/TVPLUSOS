create function public.submit_tv_reaction(p_request uuid,p_token uuid,p_name text,p_recipient text,p_body text,p_signup jsonb)
returns text language plpgsql security invoker set search_path='' as $audience$
declare edition uuid; receipt uuid; ref text;
begin
 select l.conductor_id into edition from public.production_audience_links l join public.production_conductors c on c.id=l.conductor_id
 where l.token=p_token and l.enabled and l.expires_at>now() and c.archived_at is null for update of l;
 if not found then return 'closed'; end if;
 if p_request is null then return 'invalid';end if;
 ref:='qr/'||edition::text||'/'||p_request::text;
 select id into receipt from public.production_public_messages where legacy_reference=ref and conductor_id=edition;
 if found then return receipt::text; end if;
 if (select count(*) from public.production_audience_requests where conductor_id=edition and received_at>now()-interval '1 minute')>=60 then return 'rate'; end if;
 if char_length(coalesce(p_name,''))>120 or char_length(coalesce(p_recipient,''))>120 or char_length(coalesce(p_body,''))>1000 then return 'invalid'; end if;
 if nullif(trim(coalesce(p_body,'')),'') is null and p_signup is null then return 'invalid';end if;
 if p_signup is not null and (p_signup->>'consent' is distinct from 'true' or coalesce(p_signup->>'age','') !~ '^[0-9]{2,3}$' or coalesce(p_signup->>'firstName','')='' or char_length(p_signup->>'firstName')>80 or coalesce(p_signup->>'whatsapp','') !~ '^\+[1-9][0-9]{7,14}$' or coalesce(p_signup->>'sex','') not in ('','femme','homme','autre')) then return 'invalid';end if;
 if p_signup is not null and (p_signup->>'age')::int not between 18 and 120 then return 'invalid';end if;
 delete from public.production_audience_requests where conductor_id=edition and received_at<now()-interval '1 day';
 insert into public.production_audience_requests(conductor_id) values(edition);
 if nullif(trim(coalesce(p_body,'')),'') is not null then
 insert into public.production_public_messages(conductor_id,name,recipient,body,legacy_reference) values(edition,trim(coalesce(p_name,'')),trim(coalesce(p_recipient,'')),trim(p_body),ref) returning id into receipt;
 end if;
 if p_signup is not null then
 insert into public.production_audience_subscribers(conductor_id,first_name,age,sex,whatsapp)
 values(edition,p_signup->>'firstName',(p_signup->>'age')::smallint,coalesce(p_signup->>'sex',''),p_signup->>'whatsapp')
 on conflict(whatsapp) do update set consent_at=now(),opted_out_at=null,consent_version='tvplus-whatsapp-v1';
 end if;
 return coalesce(receipt::text,'signup');
end $audience$;
revoke all on function public.submit_tv_reaction(uuid,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_tv_reaction(uuid,uuid,text,text,text,jsonb) to service_role;
