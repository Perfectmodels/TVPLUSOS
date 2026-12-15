begin;
create table if not exists public.staff_account_links (
 member_id uuid primary key references public.membres(id) on delete restrict,
 account_id uuid not null unique references public.profiles(id) on delete cascade,
 linked_by uuid references public.profiles(id) on delete set null,
 linked_at timestamptz not null default now()
);
alter table public.staff_account_links enable row level security;
revoke all on public.staff_account_links from public,anon,authenticated;
grant select,insert,update,delete on public.staff_account_links to service_role;
create or replace function public.manage_staff_account_link(p_member uuid,p_account uuid,p_actor uuid,p_remove boolean)
returns void language plpgsql security invoker set search_path='' as $fn$
declare m public.membres; p public.profiles; a_email text; a_confirmed timestamptz;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='admin') then raise exception using errcode='42501',message='Administrateur requis.'; end if;
 select * into m from public.membres where id=p_member for update;
 if not found then raise exception using errcode='23514',message='Collaborateur introuvable.';end if;
 if p_remove then
  delete from public.staff_account_links where member_id=p_member and account_id=p_account;
  if not found then raise exception using errcode='23514',message='Liaison introuvable.';end if;
 else
  select * into p from public.profiles where id=p_account;
  select email,email_confirmed_at into a_email,a_confirmed from auth.users where id=p_account;
  if p.id is null or p.role='en_attente' or a_confirmed is null or a_email is null or m.email is null or lower(trim(a_email))<>lower(trim(m.email)) then raise exception using errcode='23514',message='Compte actif, e-mail confirmé et identique à la fiche requis.';end if;
  insert into public.staff_account_links(member_id,account_id,linked_by) values(p_member,p_account,p_actor);
 end if;
 insert into public.activity_log(actor_id,role_key,entity_id,action,summary) values(p_actor,m.role,m.id,'update',case when p_remove then 'Dissociation du compte : ' else 'Association du compte : ' end||m.nom);
end $fn$;
revoke all on function public.manage_staff_account_link(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.manage_staff_account_link(uuid,uuid,uuid,boolean) to service_role;
commit;