-- Employee declarations remain private; approval is the only write to the personnel register.
alter table public.staff_registration_requests add column if not exists details jsonb not null default '{}'::jsonb;
alter table public.staff_registration_requests add column if not exists account_id uuid references public.profiles(id) on delete set null;
alter table public.staff_registration_requests add column if not exists declaration_version integer not null default 1;
alter table public.staff_registration_requests enable row level security;
revoke all on public.staff_registration_requests from public,anon,authenticated;
grant select,insert,update on public.staff_registration_requests to service_role;
create index if not exists staff_registration_account_idx on public.staff_registration_requests(account_id,submitted_at desc);
create index if not exists staff_registration_member_idx on public.staff_registration_requests(member_id,reviewed_at desc) where status='approved';
create or replace function public.submit_staff_dossier(p_name text,p_email text,p_phone text,p_role text,p_details jsonb,p_account uuid)
returns text language plpgsql security invoker set search_path='' as $fn$
declare existing public.staff_registration_requests;
begin
 perform pg_advisory_xact_lock(hashtextextended('tvplus-staff-registration',0));
 select * into existing from public.staff_registration_requests where email=lower(trim(p_email)) and status='pending' for update;
 if found then
  if p_account is not null and (existing.account_id=p_account or existing.account_id is null) then
   update public.staff_registration_requests set name=trim(p_name),phone=trim(p_phone),requested_role=p_role,details=p_details,account_id=p_account,submitted_at=now(),declaration_version=2 where id=existing.id;
   return 'received';
  end if;
  return 'received';
 end if;
 if (select count(*) from public.staff_registration_requests where submitted_at>now()-interval '1 hour')>=100 then return 'rate';end if;
 if p_account is null and exists(select 1 from public.staff_registration_requests where email=lower(trim(p_email)) and submitted_at>now()-interval '24 hours') then return 'received';end if;
 insert into public.staff_registration_requests(name,email,phone,requested_role,details,account_id,declaration_version) values(trim(p_name),lower(trim(p_email)),trim(p_phone),p_role,p_details,p_account,2);
 return 'received';
end $fn$;
revoke all on function public.submit_staff_dossier(text,text,text,text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.submit_staff_dossier(text,text,text,text,jsonb,uuid) to service_role;
create or replace function public.review_staff_dossier(p_id uuid,p_actor uuid,p_approve boolean,p_role text,p_member uuid,p_create boolean)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare r public.staff_registration_requests; m uuid; linked uuid; linked_account uuid; matches int;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role in ('admin','rh')) then raise exception using errcode='42501',message='Gestion du personnel requise.';end if;
 select * into r from public.staff_registration_requests where id=p_id for update;
 if not found or r.status<>'pending' or r.declaration_version<>2 then raise exception using errcode='23514',message='Demande déjà traitée ou introuvable.';end if;
 if p_approve then
  perform pg_advisory_xact_lock(hashtextextended('tvplus-staff-registration',0));
  select member_id into linked from public.staff_account_links where account_id=r.account_id;
  if linked is not null and p_member is distinct from linked then raise exception using errcode='23514',message='Ce compte est déjà associé à une autre fiche.';end if;
  if p_member is not null then
   if p_create then raise exception using errcode='23514',message='Choisir une seule action.';end if;
   select id into m from public.membres where id=p_member for update;
   if m is null then raise exception using errcode='23514',message='Fiche introuvable.';end if;
   select account_id into linked_account from public.staff_account_links where member_id=m;
   if r.account_id is not null and linked_account is not null and linked_account<>r.account_id then raise exception using errcode='23514',message='Cette fiche est déjà liée à un autre compte.';end if;
   if exists(select 1 from public.membres where lower(trim(email))=r.email and id<>m) then raise exception using errcode='23514',message='Une autre fiche possède cette adresse.';end if;
   -- Never change the role or access rights of an existing account from a declaration.
   update public.membres set telephone=r.phone,email=coalesce(email,r.email) where id=m;
  elsif p_create then
   if linked is not null or exists(select 1 from public.membres where lower(trim(email))=r.email or lower(trim(nom))=lower(trim(r.name))) then raise exception using errcode='23514',message='Une fiche correspond déjà. Sélectionnez-la.';end if;
   if p_role is null then raise exception using errcode='23514',message='Fonction métier obligatoire.';end if;
   insert into public.membres(nom,email,telephone,role,statut,fonctions_metier,pole) values(r.name,r.email,r.phone,p_role,'actif',array[p_role],coalesce(r.details->>'service','')) returning id into m;
  else raise exception using errcode='23514',message='Sélectionnez une fiche ou confirmez une nouvelle fiche.';end if;
  if r.account_id is not null and linked is null and linked_account is null then
   if not exists(select 1 from public.profiles p join auth.users u on u.id=p.id join public.membres x on x.id=m where p.id=r.account_id and p.role<>'en_attente' and u.email_confirmed_at is not null and lower(trim(u.email))=lower(trim(x.email))) then raise exception using errcode='23514',message='Le compte actif doit avoir la même adresse confirmée que la fiche.';end if;
   insert into public.staff_account_links(member_id,account_id,linked_by) values(m,r.account_id,p_actor);
  end if;
 end if;
 if p_approve then insert into public.activity_log(actor_id,role_key,entity_id,action,summary) select p_actor,role,m,'update','Validation de la fiche individuelle du personnel' from public.membres where id=m;end if;
 update public.staff_registration_requests set status=case when p_approve then 'approved' else 'rejected' end,reviewed_at=now(),reviewed_by=p_actor,member_id=m where id=r.id;
 return m;
end $fn$;
revoke all on function public.review_staff_dossier(uuid,uuid,boolean,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.review_staff_dossier(uuid,uuid,boolean,text,uuid,boolean) to service_role;
