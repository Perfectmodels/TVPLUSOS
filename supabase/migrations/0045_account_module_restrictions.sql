-- Per-account restrictions. These can only reduce existing role-derived permissions.
create table if not exists public.account_module_restrictions (
 account_id uuid primary key references public.profiles(id) on delete cascade,
 denied_modules text[] not null default '{}' check (denied_modules <@ array['newsroom','overview','editorial','digital','archives','cms','reports','tasks','writing','timeline','presenter','guests']::text[] and array_position(denied_modules,null) is null and cardinality(denied_modules)<=12),
 revision uuid not null default gen_random_uuid(),
 reason text not null check(length(trim(reason)) between 1 and 300),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_at timestamptz not null default now()
);
alter table public.account_module_restrictions enable row level security;
revoke all on public.account_module_restrictions from public,anon,authenticated;
grant select(account_id,denied_modules) on public.account_module_restrictions to authenticated;
grant select,insert,update on public.account_module_restrictions to service_role;
drop policy if exists account_module_restrictions_self on public.account_module_restrictions;
create policy account_module_restrictions_self on public.account_module_restrictions for select to authenticated using(account_id=(select auth.uid()));
create table if not exists public.account_module_restriction_history (
 id uuid primary key default gen_random_uuid(),
 account_id uuid references public.profiles(id) on delete set null,
 actor_id uuid references public.profiles(id) on delete set null,
 previous_modules text[] not null,
 denied_modules text[] not null,
 reason text not null,
 created_at timestamptz not null default now()
);
alter table public.account_module_restriction_history enable row level security;
revoke all on public.account_module_restriction_history from public,anon,authenticated;
grant select,insert on public.account_module_restriction_history to service_role;
create index if not exists account_module_history_account_idx on public.account_module_restriction_history(account_id,created_at desc);
create or replace function public.set_account_module_restrictions(p_account uuid,p_actor uuid,p_denied text[],p_reason text,p_revision uuid)
returns public.account_module_restrictions language plpgsql security invoker set search_path='' as $fn$
declare target_role text; oldrow public.account_module_restrictions; saved public.account_module_restrictions; denied text[];
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.';end if;
 select role into target_role from public.profiles where id=p_account for update;
 if not found or target_role in ('admin','en_attente') then raise exception using errcode='23514',message='Seuls les comptes actifs non administrateurs peuvent être restreints.';end if;
 if p_denied is null or array_position(p_denied,null) is not null or not(p_denied<@array['newsroom','overview','editorial','digital','archives','cms','reports','tasks','writing','timeline','presenter','guests']::text[]) or cardinality(p_denied)>12 or p_reason is null or length(trim(p_reason)) not between 1 and 300 then raise exception using errcode='23514',message='Restrictions ou motif invalides.';end if;
 select coalesce(array_agg(distinct v order by v),'{}') into denied from unnest(p_denied) v;
 select * into oldrow from public.account_module_restrictions where account_id=p_account;
 if oldrow.revision is distinct from p_revision then raise exception using errcode='23514',message='Permissions modifiées. Actualisez avant d’enregistrer.';end if;
 insert into public.account_module_restrictions(account_id,denied_modules,reason,updated_by) values(p_account,denied,trim(p_reason),p_actor)
 on conflict(account_id) do update set denied_modules=excluded.denied_modules,reason=excluded.reason,updated_by=p_actor,updated_at=now(),revision=gen_random_uuid() returning * into saved;
 insert into public.account_module_restriction_history(account_id,actor_id,previous_modules,denied_modules,reason) values(p_account,p_actor,coalesce(oldrow.denied_modules,'{}'),denied,trim(p_reason));
 return saved;
end $fn$;
revoke all on function public.set_account_module_restrictions(uuid,uuid,text[],text,uuid) from public,anon,authenticated;
grant execute on function public.set_account_module_restrictions(uuid,uuid,text[],text,uuid) to service_role;
