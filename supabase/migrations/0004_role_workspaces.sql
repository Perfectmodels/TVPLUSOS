alter table public.profiles
  add column if not exists role_metier text;

alter table public.profiles
  drop constraint if exists profiles_role_metier_check;

alter table public.profiles
  add constraint profiles_role_metier_check
  check (
    role_metier is null
    or role_metier in (
      'directeur_information',
      'redacteur_en_chef',
      'community_manager',
      'presentateur',
      'maquilleuse',
      'regie_son_image',
      'secretariat',
      'juriste',
      'pole_innovation_tech'
    )
  );

alter table public.profiles
  add column if not exists modified_by uuid references auth.users (id) on delete set null;

create table if not exists public.workspace_items (
  id uuid primary key default gen_random_uuid(),
  role_key text not null check (
    role_key in (
      'directeur_information',
      'redacteur_en_chef',
      'community_manager',
      'presentateur',
      'maquilleuse',
      'regie_son_image',
      'secretariat',
      'juriste',
      'pole_innovation_tech'
    )
  ),
  type text not null,
  title text not null check (char_length(title) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'a_faire'
    check (status in ('a_faire', 'en_cours', 'bloque', 'termine')),
  due_at timestamptz,
  details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(details) = 'object'),
  assigned_to uuid references auth.users (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);

create index if not exists workspace_items_role_created_idx
  on public.workspace_items (role_key, created_at desc)
  where archived_at is null;

create index if not exists workspace_items_role_due_idx
  on public.workspace_items (role_key, due_at)
  where archived_at is null;

alter table public.workspace_items enable row level security;

create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  role_key text not null,
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'archive')),
  summary text not null,
  created_at timestamptz not null default now()
);

alter table public.activity_log enable row level security;

create or replace function public.serialize_admin_role_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(68423190514017);
  return null;
end;
$$;

drop trigger if exists profiles_serialize_admin_changes on public.profiles;
create trigger profiles_serialize_admin_changes
  before update of role or delete on public.profiles
  for each statement execute function public.serialize_admin_role_changes();

create or replace function public.prevent_last_admin_removal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  admin_count integer;
begin
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin') then
    perform id from public.profiles where role = 'admin' for update;
    get diagnostics admin_count = row_count;
    if admin_count <= 1 then
      raise exception using
        errcode = '23514',
        message = 'Impossible de retirer le dernier administrateur.';
    end if;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_last_admin_change on public.profiles;
create trigger profiles_prevent_last_admin_change
  before update of role or delete on public.profiles
  for each row execute function public.prevent_last_admin_removal();

create or replace function public.audit_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
begin
  if tg_op = 'DELETE' then
    actor := old.modified_by;
    insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
    values (actor, 'administration', old.id, 'archive', 'Suppression d’un compte utilisateur');
    return old;
  end if;

  actor := new.modified_by;
  if actor is not null then
    insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
    values (actor, 'administration', new.id, 'update', 'Modification d’un compte utilisateur');
  end if;
  return new;
end;
$$;

drop trigger if exists profile_changes_audit on public.profiles;
create trigger profile_changes_audit
  after update of nom, role, role_metier or delete on public.profiles
  for each row execute function public.audit_profile_changes();

create or replace function public.audit_workspace_item()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid;
  event_action text;
begin
  if tg_op = 'INSERT' then
    actor := new.created_by;
    event_action := 'create';
  else
    actor := new.updated_by;
    event_action := case
      when old.archived_at is null and new.archived_at is not null then 'archive'
      else 'update'
    end;
    new.updated_at := now();
  end if;

  insert into public.activity_log (actor_id, role_key, entity_id, action, summary)
  values (
    actor,
    new.role_key,
    new.id,
    event_action,
    case event_action
      when 'create' then 'Création : ' || new.title
      when 'archive' then 'Archivage : ' || new.title
      else 'Modification : ' || new.title
    end
  );

  return new;
end;
$$;

drop trigger if exists workspace_item_audit on public.workspace_items;
create trigger workspace_item_audit
  before insert or update on public.workspace_items
  for each row execute function public.audit_workspace_item();

revoke all on public.workspace_items from anon, authenticated;
revoke all on public.activity_log from anon, authenticated;
grant all on public.workspace_items to service_role;
grant all on public.activity_log to service_role;
