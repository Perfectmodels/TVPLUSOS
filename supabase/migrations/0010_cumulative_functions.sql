alter table public.profiles
  add column if not exists role_metiers text[] not null default '{}';

update public.profiles
set role_metiers = array[role_metier]
where role_metier is not null and cardinality(role_metiers) = 0;

alter table public.profiles
  drop constraint if exists profiles_role_metier_check;
alter table public.profiles
  add constraint profiles_role_metier_check check (
    role_metier is null or role_metier in (
      'directeur_information', 'president_directeur_general', 'redacteur_en_chef',
      'chef_edition', 'journaliste', 'correspondant', 'realisateur',
      'community_manager', 'presentateur', 'maquilleuse', 'regie_son_image',
      'secretariat', 'juriste', 'documentaliste', 'pole_innovation_tech'
    )
  );

alter table public.profiles
  drop constraint if exists profiles_role_metiers_check;
alter table public.profiles
  add constraint profiles_role_metiers_check check (
    role_metiers <@ array[
      'directeur_information', 'president_directeur_general', 'redacteur_en_chef',
      'chef_edition', 'journaliste', 'correspondant', 'realisateur',
      'community_manager', 'presentateur', 'maquilleuse', 'regie_son_image',
      'secretariat', 'juriste', 'documentaliste', 'pole_innovation_tech'
    ]::text[]
  );

alter table public.profiles
  drop constraint if exists profiles_role_metier_primary_check;
alter table public.profiles
  add constraint profiles_role_metier_primary_check check (
    role_metier is null or role_metier = any(role_metiers)
  );

alter table public.membres
  drop constraint if exists membres_role_check;
alter table public.membres
  add constraint membres_role_check check (role in (
    'directeur_information', 'president_directeur_general', 'redacteur_en_chef',
    'chef_edition', 'journaliste', 'correspondant', 'realisateur',
    'community_manager', 'presentateur', 'maquilleuse', 'regie_son_image',
    'secretariat', 'juriste', 'documentaliste', 'pole_innovation_tech'
  ));

alter table public.workspace_items
  drop constraint if exists workspace_items_role_key_check;
alter table public.workspace_items
  add constraint workspace_items_role_key_check check (role_key in (
    'directeur_information', 'president_directeur_general', 'redacteur_en_chef',
    'chef_edition', 'journaliste', 'correspondant', 'realisateur',
    'community_manager', 'presentateur', 'maquilleuse', 'regie_son_image',
    'secretariat', 'juriste', 'documentaliste', 'pole_innovation_tech'
  ));

drop trigger if exists profile_changes_audit on public.profiles;
create trigger profile_changes_audit
  after update of nom, role, role_metier, role_metiers or delete on public.profiles
  for each row execute function public.audit_profile_changes();
