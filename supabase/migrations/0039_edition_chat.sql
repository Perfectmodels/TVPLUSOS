begin;
create table if not exists public.production_edition_chat (
 id uuid primary key default gen_random_uuid(),
 conductor_id uuid not null references public.production_conductors(id) on delete restrict,
 author_id uuid references public.profiles(id) on delete set null,
 author_name text not null,
 body text not null check(length(trim(body)) between 1 and 1000),
 created_at timestamptz not null default now()
);
create index if not exists production_edition_chat_edition_idx on public.production_edition_chat(conductor_id,created_at desc,id);
create index if not exists production_edition_chat_author_idx on public.production_edition_chat(author_id,created_at desc);
alter table public.production_edition_chat enable row level security;
revoke all on public.production_edition_chat from public,anon,authenticated;
grant select,insert on public.production_edition_chat to service_role;
create or replace function public.post_edition_chat(p_conductor uuid,p_author uuid,p_body text)
returns public.production_edition_chat language plpgsql security invoker set search_path='' as $fn$
declare result public.production_edition_chat; n text;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_author::text,0));
 select nom into n from public.profiles where id=p_author and role<>'en_attente';
 if not found or not exists(select 1 from public.production_conductors where id=p_conductor and archived_at is null and workflow_state not in ('clos','archive')) then raise exception using errcode='23514',message='Discussion indisponible.';end if;
 if (select count(*) from public.production_edition_chat where author_id=p_author and created_at>now()-interval '1 minute')>=10 then raise exception using errcode='23514',message='Limite de messages atteinte.';end if;
 insert into public.production_edition_chat(conductor_id,author_id,author_name,body) values(p_conductor,p_author,coalesce(nullif(n,''),'Collaborateur'),trim(p_body)) returning * into result;
 return result;
end $fn$;
revoke all on function public.post_edition_chat(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.post_edition_chat(uuid,uuid,text) to service_role;
commit;