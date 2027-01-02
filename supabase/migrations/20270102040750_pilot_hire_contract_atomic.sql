-- Create a roster record and its initial contract in one transaction.
-- No authentication account, grants, or existing records are modified.
create or replace function public.tv_pilot_create_hire_contract(p_actor uuid,p_name text,p_role text,p_email text,p_phone text,p_service text,p_data jsonb)
returns uuid language plpgsql security invoker set search_path='' as $fn$
declare m uuid; ctr uuid;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role<>'en_attente' and (
   'president_directeur_general'=any(role_metiers) or role_metier='president_directeur_general'
   or (role<>'admin' and (role='rh' or 'responsable_rh'=any(role_metiers) or role_metier='responsable_rh'))
 )) then raise exception 'Direction ou RH requises' using errcode='42501'; end if;
 if length(trim(coalesce(p_name,''))) not between 2 and 120 or coalesce(p_role,'')='' or coalesce(p_service,'')='' or coalesce(p_data->>'type','') not in ('CDI','CDD','Avenant','Stage','Prestation') or coalesce(p_data->>'status','') not in ('Brouillon','À signer','Actif','À renouveler','Terminé','Archivé') or nullif(p_data->>'start','') is null or (p_data->>'type'='CDD' and nullif(p_data->>'end','') is null) or (nullif(p_data->>'end','') is not null and (p_data->>'end')::date<(p_data->>'start')::date) then raise exception 'Données contractuelles invalides' using errcode='23514'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tvplus-staff-registration',0));
 if exists(select 1 from public.membres where lower(trim(nom))=lower(trim(p_name)) or (p_email is not null and lower(trim(email))=lower(trim(p_email)))) then raise exception 'Fiche existante' using errcode='23505'; end if;
 insert into public.membres(nom,email,telephone,role,statut,fonctions_metier,pole)
 values(trim(p_name),nullif(lower(trim(p_email)),''),coalesce(p_phone,''),p_role,'actif',array[p_role],p_service) returning id into m;
 ctr:=public.tv_pilot_commit(p_actor,null,'hrcontracts',0,m,p_service,p_data||jsonb_build_object('employee',m,'service',p_service),null,'Création','Nouveau salarié et contrat enregistrés',null);
 return ctr;
end $fn$;
revoke all on function public.tv_pilot_create_hire_contract(uuid,text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tv_pilot_create_hire_contract(uuid,text,text,text,text,text,jsonb) to service_role;
