-- Staff directory is independent of Auth. No account or privilege is created by importing a fiche.
begin;
alter table public.membres alter column email drop not null;
alter table public.membres
 add column if not exists matricule_source text,
 add column if not exists pole text not null default '',
 add column if not exists specialites text not null default '',
 add column if not exists fonction_source text not null default '',
 add column if not exists fonctions_metier text[] not null default '{}',
 add column if not exists sujets_historiques integer check(sujets_historiques>=0),
 add column if not exists photo_url text;
alter table public.membres drop constraint if exists membres_fonctions_metier_check;
alter table public.membres add constraint membres_fonctions_metier_check check(fonctions_metier <@ array['directeur_information','president_directeur_general','redacteur_en_chef','chef_edition','journaliste','correspondant','realisateur','community_manager','presentateur','maquilleuse','regie_son_image','secretariat','juriste','documentaliste','pole_innovation_tech']::text[]);
-- Keep unlinked historical fiches visible in the import registry until the new UI is deployed.
update public.membres m set matricule_source=coalesce(m.matricule_source,r.fiche->>'matricule_source'),
 pole=case when m.pole='' then coalesce(r.fiche->>'pole','') else m.pole end,
 specialites=case when m.specialites='' then coalesce(r.fiche->>'specialites_source','') else m.specialites end,
 fonction_source=case when m.fonction_source='' then coalesce(r.fiche->>'fonction_source','') else m.fonction_source end,
 fonctions_metier=case when cardinality(m.fonctions_metier)=0 then array(select jsonb_array_elements_text(coalesce(r.fiche->'roles_metier_proposes','[]'::jsonb))) else m.fonctions_metier end,
 sujets_historiques=coalesce(m.sujets_historiques,(r.fiche->>'sujets_attribues_source')::integer),
 photo_url=coalesce(m.photo_url,r.fiche->>'photo_url')
 from public.journalist_import_registry r where r.member_id=m.id;
update public.membres set fonctions_metier=array[role] where cardinality(fonctions_metier)=0;
-- A manager may explicitly finish an import from the new UI; one transaction links the new fiche.
create or replace function public.complete_personnel_import(p_source_key text,p_fiche jsonb)
returns public.membres language plpgsql security invoker set search_path='' as $personnel$
declare r public.journalist_import_registry; m public.membres;
begin
 select * into r from public.journalist_import_registry where source_key=p_source_key for update;
 if not found or r.member_id is not null then raise exception using errcode='23514',message='Cette fiche a déjà été rattachée ou est introuvable.';end if;
 insert into public.membres(nom,email,telephone,role,statut,matricule_source,pole,specialites,fonction_source,fonctions_metier,sujets_historiques)
 values(p_fiche->>'nom',nullif(p_fiche->>'email',''),p_fiche->>'telephone',p_fiche->>'role',p_fiche->>'statut',nullif(p_fiche->>'matricule_source',''),p_fiche->>'pole',p_fiche->>'specialites',p_fiche->>'fonction_source',array(select jsonb_array_elements_text(p_fiche->'fonctions_metier')),(r.fiche->>'sujets_attribues_source')::integer) returning * into m;
 update public.journalist_import_registry set member_id=m.id where source_key=p_source_key;
 return m;
end $personnel$;
revoke all on function public.complete_personnel_import(text,jsonb) from public,anon,authenticated;
grant execute on function public.complete_personnel_import(text,jsonb) to service_role;
commit;
