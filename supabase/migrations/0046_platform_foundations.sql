-- Reusable role profiles: apply an explicit snapshot of existing métier capabilities.
create table public.custom_role_templates(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 2 and 80),
 description text not null default '' check(length(description)<=500),
 business_roles text[] not null check(cardinality(business_roles) between 1 and 15 and array_position(business_roles,null) is null and business_roles <@ array['directeur_information','president_directeur_general','redacteur_en_chef','chef_edition','journaliste','correspondant','realisateur','community_manager','presentateur','maquilleuse','regie_son_image','secretariat','juriste','documentaliste','pole_innovation_tech']::text[]),
 denied_modules text[] not null default '{}' check(cardinality(denied_modules)<=12 and array_position(denied_modules,null) is null and denied_modules <@ array['newsroom','overview','editorial','digital','archives','cms','reports','tasks','writing','timeline','presenter','guests']::text[]),
 archived boolean not null default false,revision uuid not null default gen_random_uuid(),
 updated_by uuid references public.profiles(id) on delete set null,updated_at timestamptz not null default now()
);
create unique index custom_role_template_name_unique on public.custom_role_templates(lower(trim(name)));
create table public.custom_role_application_history(
 id uuid primary key default gen_random_uuid(),template_id uuid not null references public.custom_role_templates(id),
 account_id uuid references public.profiles(id) on delete set null,actor_id uuid references public.profiles(id) on delete set null,
 previous_roles text[] not null,applied_roles text[] not null,denied_modules text[] not null,template_name text not null,
 reason text not null check(length(trim(reason)) between 1 and 300),created_at timestamptz not null default now()
);
alter table public.custom_role_templates enable row level security;
alter table public.custom_role_application_history enable row level security;
revoke all on public.custom_role_templates,public.custom_role_application_history from public,anon,authenticated;
grant select,insert,update on public.custom_role_templates to service_role;
grant select,insert on public.custom_role_application_history to service_role;
create index custom_role_history_account_idx on public.custom_role_application_history(account_id,created_at desc);
create or replace function public.save_custom_role_template(p_id uuid,p_revision uuid,p_name text,p_description text,p_roles text[],p_denied text[],p_archived boolean,p_actor uuid)
returns public.custom_role_templates language plpgsql security invoker set search_path='' as $fn$
declare r public.custom_role_templates;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.';end if;
 if p_id is null then
  insert into public.custom_role_templates(name,description,business_roles,denied_modules,archived,updated_by) values(trim(p_name),trim(p_description),p_roles,p_denied,p_archived,p_actor) returning * into r;
 else
  update public.custom_role_templates set name=trim(p_name),description=trim(p_description),business_roles=p_roles,denied_modules=p_denied,archived=p_archived,updated_by=p_actor,updated_at=now(),revision=gen_random_uuid() where id=p_id and revision=p_revision returning * into r;
  if not found then raise exception using errcode='23514',message='Modèle modifié. Actualisez.';end if;
 end if;
 return r;
end $fn$;
create or replace function public.apply_custom_role_template(p_template uuid,p_revision uuid,p_account uuid,p_actor uuid,p_reason text)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare t public.custom_role_templates; p public.profiles; r public.account_module_restrictions; d text[]; event_id uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.';end if;
 if p_reason is null or length(trim(p_reason)) not between 1 and 300 then raise exception using errcode='23514',message='Motif obligatoire.';end if;
 select * into t from public.custom_role_templates where id=p_template and revision=p_revision and not archived for share;
 if not found then raise exception using errcode='23514',message='Modèle indisponible ou modifié.';end if;
 select * into p from public.profiles where id=p_account for update;
 if not found or p.role in ('admin','en_attente') or p.id=p_actor then raise exception using errcode='23514',message='Compte actif non administrateur requis.';end if;
 select * into r from public.account_module_restrictions where account_id=p_account;
 select coalesce(array_agg(distinct v order by v),'{}') into d from unnest(coalesce(r.denied_modules,'{}')||t.denied_modules) v;
 update public.profiles set role_metier=t.business_roles[1],role_metiers=t.business_roles,modified_by=p_actor where id=p_account;
 perform public.set_account_module_restrictions(p_account,p_actor,d,p_reason,r.revision);
 insert into public.custom_role_application_history(template_id,account_id,actor_id,previous_roles,applied_roles,denied_modules,template_name,reason) values(t.id,p_account,p_actor,p.role_metiers,t.business_roles,d,t.name,trim(p_reason)) returning id into event_id;
 return event_id;
end $fn$;
revoke all on function public.save_custom_role_template(uuid,uuid,text,text,text[],text[],boolean,uuid),public.apply_custom_role_template(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.save_custom_role_template(uuid,uuid,text,text,text[],text[],boolean,uuid),public.apply_custom_role_template(uuid,uuid,uuid,uuid,text) to service_role;

-- Registry only: the historical organization stays the only live data perimeter.
create table public.tv_organizations(
 id uuid primary key default gen_random_uuid(),slug text not null unique check(slug~'^[a-z0-9][a-z0-9-]{1,59}$'),name text not null check(length(trim(name)) between 2 and 100),
 state text not null default 'draft' check(state in ('primary','draft','archived')),
 created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now(),
 check((state='primary')=(slug='tvplus-afrique'))
);
insert into public.tv_organizations(id,slug,name,state) values('00000000-0000-4000-8000-000000000241','tvplus-afrique','TV+ Afrique','primary');
create table public.tv_media_entities(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.tv_organizations(id) on delete restrict,
 name text not null check(length(trim(name)) between 2 and 100),kind text not null check(kind in ('television','radio','digital')),
 created_at timestamptz not null default now(),unique(organization_id,name,kind)
);
insert into public.tv_media_entities(organization_id,name,kind) values('00000000-0000-4000-8000-000000000241','TV+ Afrique','television'),('00000000-0000-4000-8000-000000000241','TV+ Afrique Digital','digital');
alter table public.tv_organizations enable row level security;
alter table public.tv_media_entities enable row level security;
revoke all on public.tv_organizations,public.tv_media_entities from public,anon,authenticated;
grant select,insert on public.tv_organizations,public.tv_media_entities to service_role;

-- Read-only gateway: one expiring, revocable key per named connector and edition.
create table public.tv_gateway_connectors(
 id uuid primary key default gen_random_uuid(),organization_id uuid not null references public.tv_organizations(id),
 conductor_id uuid not null references public.production_conductors(id) on delete restrict,
 name text not null check(length(trim(name)) between 2 and 100),key_hash text not null unique check(key_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz not null,revoked_at timestamptz,last_seen_at timestamptz,
 window_started_at timestamptz not null default now(),request_count integer not null default 0,
 created_by uuid references public.profiles(id) on delete set null,created_at timestamptz not null default now(),
 check(organization_id='00000000-0000-4000-8000-000000000241')
);
create table public.tv_gateway_audit(
 id uuid primary key default gen_random_uuid(),connector_id uuid not null references public.tv_gateway_connectors(id),
 action text not null check(action in ('heartbeat','rundown')),created_at timestamptz not null default now()
);
create index tv_gateway_audit_idx on public.tv_gateway_audit(connector_id,created_at desc);
alter table public.tv_gateway_connectors enable row level security;
alter table public.tv_gateway_audit enable row level security;
revoke all on public.tv_gateway_connectors,public.tv_gateway_audit from public,anon,authenticated;
grant select,insert,update on public.tv_gateway_connectors to service_role;
grant select,insert on public.tv_gateway_audit to service_role;
create or replace function public.read_tv_gateway(p_hash text,p_action text)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare k public.tv_gateway_connectors; c public.production_conductors; payload jsonb;
begin
 if p_action not in ('heartbeat','rundown') or p_hash is null or p_hash!~'^[0-9a-f]{64}$' then return jsonb_build_object('status','denied');end if;
 select * into k from public.tv_gateway_connectors where key_hash=p_hash and revoked_at is null and expires_at>now() for update;
 if not found then return jsonb_build_object('status','denied');end if;
 if k.window_started_at>now()-interval '1 minute' and k.request_count>=30 then return jsonb_build_object('status','rate');end if;
 update public.tv_gateway_connectors set last_seen_at=now(),request_count=case when window_started_at<=now()-interval '1 minute' then 1 else request_count+1 end,window_started_at=case when window_started_at<=now()-interval '1 minute' then now() else window_started_at end where id=k.id;
 insert into public.tv_gateway_audit(connector_id,action) values(k.id,p_action);
 if p_action='heartbeat' then return jsonb_build_object('status','ok','connector',k.id,'serverTime',now());end if;
 select * into c from public.production_conductors where id=k.conductor_id and archived_at is null and workflow_state in ('valide','transfere_antenne','clos');
 if not found then return jsonb_build_object('status','not_ready');end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'type',s.subject_type,'position',s.position,'durationSeconds',s.duration_seconds,'liveState',s.live_state) order by s.position,s.id),'[]') into payload from public.production_subjects s where s.conductor_id=c.id and s.archived_at is null and s.hidden_at is null;
 return jsonb_build_object('status','ok','edition',jsonb_build_object('id',c.id,'name',c.name,'airDate',c.air_date,'plannedStart',c.planned_start,'workflow',c.workflow_state),'sequences',payload,'serverTime',now());
end $fn$;
revoke all on function public.read_tv_gateway(text,text) from public,anon,authenticated;
grant execute on function public.read_tv_gateway(text,text) to service_role;
