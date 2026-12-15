-- One official immutable staff number per directory record, from the existing TVP sequence.
-- Imported legacy references remain untouched. Auth profiles retain their existing identifiers.
begin;
alter table public.membres add column if not exists matricule text;
do $staff$
declare m record;
begin
 for m in select id from public.membres where matricule is null order by created_at,nom,id for update loop
  update public.membres set matricule='TVP-'||lpad(nextval('public.tvplus_staff_number_seq')::text,7,'0') where id=m.id;
 end loop;
end $staff$;
create unique index if not exists membres_matricule_unique on public.membres(matricule);
alter table public.membres alter column matricule set not null;
alter table public.membres add constraint membres_matricule_format check(matricule ~ '^TVP-[0-9]{7}$');
create trigger tvplus_assign_member_matricule before insert or update on public.membres
 for each row execute function public.tvplus_assign_staff_matricule();
grant usage on sequence public.tvplus_staff_number_seq to service_role;
-- Complete the two known historical dossiers without creating authentication accounts.
do $pending$
declare r record;
begin
 for r in select source_key,fiche from public.journalist_import_registry
 where member_id is null and source_key in ('php:gwladys nziengui','php:lidia regnery') and nullif(trim(fiche->>'email'),'') is null order by source_key
 loop
  perform public.complete_personnel_import(r.source_key,jsonb_build_object(
   'nom',r.fiche->>'nom','email','','telephone',coalesce(r.fiche->>'telephone_source',''),
   'role',coalesce(r.fiche->'roles_metier_proposes'->>0,'journaliste'),'statut','actif',
   'matricule_source',coalesce(r.fiche->>'matricule_source',''),'pole',coalesce(r.fiche->>'pole',''),
   'specialites',coalesce(r.fiche->>'specialites_source',''),'fonction_source',coalesce(r.fiche->>'fonction_source',''),
   'fonctions_metier',coalesce(r.fiche->'roles_metier_proposes','["journaliste"]'::jsonb)));
 end loop;
end $pending$;
commit;
