begin;
create table public.production_audience_links(
 conductor_id uuid primary key references public.production_conductors(id) on delete cascade,
 token uuid not null unique default gen_random_uuid(),
 expires_at timestamptz not null default now()+interval '48 hours',
 enabled boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.production_audience_subscribers(
 id uuid primary key default gen_random_uuid(),
 conductor_id uuid references public.production_conductors(id) on delete set null,
 first_name text not null check(char_length(first_name) between 1 and 80),
 age smallint not null check(age between 18 and 120),
 sex text not null default '' check(sex in ('','femme','homme','autre')),
 whatsapp text not null unique check(whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
 consent_at timestamptz not null default now(),
 consent_version text not null default 'tvplus-whatsapp-v1',
 opted_out_at timestamptz
);
create table public.production_audience_requests(
 id uuid primary key default gen_random_uuid(),
 conductor_id uuid not null references public.production_conductors(id) on delete cascade,
 received_at timestamptz not null default now()
);
create index audience_requests_rate_idx on public.production_audience_requests(conductor_id,received_at);
alter table public.production_audience_links enable row level security;
alter table public.production_audience_subscribers enable row level security;
alter table public.production_audience_requests enable row level security;
revoke all on public.production_audience_links,public.production_audience_subscribers,public.production_audience_requests from public,anon,authenticated;
grant select,insert,update,delete on public.production_audience_links,public.production_audience_subscribers,public.production_audience_requests to service_role;
create function public.submit_tv_audience(p_token uuid,p_name text,p_recipient text,p_body text,p_signup jsonb)
returns text language plpgsql security invoker set search_path='' as $audience$
declare edition uuid;
begin
 select l.conductor_id into edition from public.production_audience_links l join public.production_conductors c on c.id=l.conductor_id
 where l.token=p_token and l.enabled and l.expires_at>now() and c.archived_at is null for update of l;
 if not found then return 'closed'; end if;
 if (select count(*) from public.production_audience_requests where conductor_id=edition and received_at>now()-interval '1 minute')>=60 then return 'rate'; end if;
 if char_length(coalesce(p_name,''))>120 or char_length(coalesce(p_recipient,''))>120 or char_length(coalesce(p_body,''))>1000 then return 'invalid'; end if;
 if nullif(trim(coalesce(p_body,'')),'') is null and p_signup is null then return 'invalid';end if;
 if p_signup is not null and (p_signup->>'consent' is distinct from 'true' or coalesce(p_signup->>'age','') !~ '^[0-9]{2,3}$' or coalesce(p_signup->>'firstName','')='' or char_length(p_signup->>'firstName')>80 or coalesce(p_signup->>'whatsapp','') !~ '^\+[1-9][0-9]{7,14}$' or coalesce(p_signup->>'sex','') not in ('','femme','homme','autre')) then return 'invalid';end if;
 if p_signup is not null and (p_signup->>'age')::int not between 18 and 120 then return 'invalid';end if;
 delete from public.production_audience_requests where conductor_id=edition and received_at<now()-interval '1 day';
 insert into public.production_audience_requests(conductor_id) values(edition);
 if nullif(trim(coalesce(p_body,'')),'') is not null then
 insert into public.production_public_messages(conductor_id,name,recipient,body) values(edition,trim(coalesce(p_name,'')),trim(coalesce(p_recipient,'')),trim(p_body));
 end if;
 if p_signup is not null then
 insert into public.production_audience_subscribers(conductor_id,first_name,age,sex,whatsapp)
 values(edition,p_signup->>'firstName',(p_signup->>'age')::smallint,coalesce(p_signup->>'sex',''),p_signup->>'whatsapp')
 on conflict(whatsapp) do update set consent_at=now(),opted_out_at=null,consent_version='tvplus-whatsapp-v1';
 end if;
 return 'ok';
end $audience$;
revoke all on function public.submit_tv_audience(uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.submit_tv_audience(uuid,text,text,text,jsonb) to service_role;
commit;
