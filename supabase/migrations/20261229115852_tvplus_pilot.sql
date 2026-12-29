begin;
-- Pilot est une extension d'AOS : aucun compte ni collaborateur dupliqué.
-- Les droits financiers ne sont pas hérités du rôle d'administration technique.
create table public.tv_pilot_access (
 account_id uuid not null references public.profiles(id) on delete cascade,
 business_role text not null check (business_role in ('finance','commercial')),
 granted_by uuid references public.profiles(id) on delete set null,
 granted_at timestamptz not null default now(),
 primary key(account_id,business_role)
);
create table public.tv_pilot_records (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('hrcontracts','leaves','objectives','payroll','clients','prospects','contracts','quotes','invoices','expenses','transactions','budgets','docs','requests')),
 employee_id uuid references public.membres(id) on delete restrict,
 service text not null default '',
 data jsonb not null check(jsonb_typeof(data)='object'),
 unique_key text,
 revision integer not null default 1 check(revision>0),
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index tv_pilot_records_unique_key on public.tv_pilot_records(kind,unique_key) where unique_key is not null;
create index tv_pilot_records_kind_created on public.tv_pilot_records(kind,created_at desc);
create index tv_pilot_records_employee on public.tv_pilot_records(employee_id,kind);
create table public.tv_pilot_audit (
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null,
 action text not null, kind text not null, record_id uuid, detail text not null default '', created_at timestamptz not null default now()
);
alter table public.tv_pilot_access enable row level security;
alter table public.tv_pilot_records enable row level security;
alter table public.tv_pilot_audit enable row level security;
revoke all on public.tv_pilot_access,public.tv_pilot_records,public.tv_pilot_audit from public,anon,authenticated;
grant select,insert,update,delete on public.tv_pilot_access to service_role;
grant select,insert,update on public.tv_pilot_records to service_role;
grant select,insert on public.tv_pilot_audit to service_role;
-- Ecritures et journal dans une seule transaction. Pas d'accès depuis le navigateur.
create function public.tv_pilot_commit(p_actor uuid,p_id uuid,p_kind text,p_revision integer,p_employee uuid,p_service text,p_data jsonb,p_unique text,p_action text,p_detail text,p_ledger jsonb default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid; old_row public.tv_pilot_records;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role<>'en_attente') then raise exception 'Compte inactif' using errcode='42501'; end if;
 if p_id is null then
   insert into public.tv_pilot_records(kind,employee_id,service,data,unique_key,created_by) values(p_kind,p_employee,p_service,p_data,p_unique,p_actor) returning id into v_id;
 else
   select * into old_row from public.tv_pilot_records where id=p_id and kind=p_kind for update;
   if not found or old_row.revision<>p_revision then raise exception 'Version modifiée' using errcode='40001'; end if;
   if p_ledger is not null then
     if p_kind not in ('expenses','invoices') then raise exception 'Nature de règlement invalide'; end if;
     insert into public.tv_pilot_records(kind,service,data,unique_key,created_by) values('transactions',p_service,p_ledger,p_ledger->>'unique_key',p_actor);
   end if;
   update public.tv_pilot_records set employee_id=p_employee,service=p_service,data=p_data,unique_key=p_unique,revision=revision+1,updated_at=now() where id=p_id returning id into v_id;
 end if;
 insert into public.tv_pilot_audit(actor_id,action,kind,record_id,detail) values(p_actor,p_action,p_kind,v_id,p_detail);
 return v_id;
end $$;
revoke all on function public.tv_pilot_commit(uuid,uuid,text,integer,uuid,text,jsonb,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tv_pilot_commit(uuid,uuid,text,integer,uuid,text,jsonb,text,text,text,jsonb) to service_role;
create function public.tv_pilot_grant(p_actor uuid,p_account uuid,p_role text,p_enable boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=p_actor and role<>'en_attente' and ('president_directeur_general'=any(role_metiers) or role_metier='president_directeur_general')) then raise exception 'Direction générale requise' using errcode='42501'; end if;
 if p_role not in ('finance','commercial') or not exists(select 1 from public.profiles where id=p_account and role<>'en_attente') then raise exception 'Affectation invalide'; end if;
 if p_enable then insert into public.tv_pilot_access(account_id,business_role,granted_by) values(p_account,p_role,p_actor) on conflict do nothing; else delete from public.tv_pilot_access where account_id=p_account and business_role=p_role; end if;
 insert into public.tv_pilot_audit(actor_id,action,kind,record_id,detail) values(p_actor,case when p_enable then 'Habilitation accordée' else 'Habilitation retirée' end,'access',p_account,p_role);
end $$;
revoke all on function public.tv_pilot_grant(uuid,uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.tv_pilot_grant(uuid,uuid,text,boolean) to service_role;
commit;
