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
-- Import the two previously unlinked fiches, with null email and no fabricated contact.
do $$
declare r record; mid uuid;
begin
 for r in select source_key,fiche from public.journalist_import_registry where member_id is null and nullif(trim(fiche->>'email'),'') is null and nullif(trim(fiche->>'nom'),'') is not null loop
  select id into mid from public.membres where lower(trim(nom))=lower(trim(r.fiche->>'nom')) and email is null limit 1;
  if mid is null then
   insert into public.membres(nom,email,telephone,role,statut)
   values(r.fiche->>'nom',null,coalesce(r.fiche->>'telephone_source',''),coalesce(r.fiche->'roles_metier_proposes'->>0,'journaliste'),'actif') returning id into mid;
  end if;
  update public.journalist_import_registry set member_id=mid where source_key=r.source_key and member_id is null;
  mid:=null;
 end loop;
end $$;
update public.membres m set matricule_source=coalesce(m.matricule_source,r.fiche->>'matricule_source'),
 pole=case when m.pole='' then coalesce(r.fiche->>'pole','') else m.pole end,
 specialites=case when m.specialites='' then coalesce(r.fiche->>'specialites_source','') else m.specialites end,
 fonction_source=case when m.fonction_source='' then coalesce(r.fiche->>'fonction_source','') else m.fonction_source end,
 fonctions_metier=case when cardinality(m.fonctions_metier)=0 then array(select jsonb_array_elements_text(coalesce(r.fiche->'roles_metier_proposes','[]'::jsonb))) else m.fonctions_metier end,
 sujets_historiques=coalesce(m.sujets_historiques,(r.fiche->>'sujets_attribues_source')::integer),
 photo_url=coalesce(m.photo_url,r.fiche->>'photo_url')
 from public.journalist_import_registry r where r.member_id=m.id;
update public.membres set fonctions_metier=array[role] where cardinality(fonctions_metier)=0;
commit;
