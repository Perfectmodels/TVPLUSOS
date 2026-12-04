-- Recette automatisée : édition de deux heures, dérivée du conducteur lupus / SEEG.
-- Exécuter sur une base jetable migrée jusqu'à 0022 avec un utilisateur de test.
begin;
do $$
declare
  actor uuid;
  first_edition uuid;
  copy_edition uuid;
  structure_edition uuid;
  old_snapshot jsonb;
  test_name text := 'Recette Parlons-en ' || gen_random_uuid();
  fixture jsonb := '[
    {"title":"Générique","subject_type":"lancement","duration_seconds":30},
    {"title":"Ouverture et salutations","subject_type":"lancement","duration_seconds":120},
    {"title":"Invités et lignes","subject_type":"plateau","duration_seconds":180},
    {"title":"Transition comprendre le sujet","subject_type":"lancement","duration_seconds":10},
    {"title":"Comprendre le lupus","subject_type":"plateau","duration_seconds":1160},
    {"title":"Transition vos questions","subject_type":"lancement","duration_seconds":10},
    {"title":"Questions des téléspectateurs","subject_type":"plateau","duration_seconds":1790},
    {"title":"Synthèse lupus","subject_type":"plateau","duration_seconds":300},
    {"title":"Lancement SEEG","subject_type":"lancement","duration_seconds":240},
    {"title":"Transition comprendre la réforme","subject_type":"lancement","duration_seconds":10},
    {"title":"Comprendre la réforme","subject_type":"plateau","duration_seconds":1190},
    {"title":"Transition questions SEEG","subject_type":"lancement","duration_seconds":10},
    {"title":"Questions sur la SEEG","subject_type":"plateau","duration_seconds":1790},
    {"title":"Synthèse et clôture","subject_type":"plateau","duration_seconds":360}
  ]';
  result jsonb;
begin
  select id into actor from auth.users limit 1;
  if actor is null then raise exception 'Utilisateur auth de test requis'; end if;
  result := public.create_production_edition(test_name, date '2099-12-01', actor,
    'parlons-en', 7200, fixture, null, false);
  first_edition := (result->>'id')::uuid;

  update public.production_subjects
    set script='Bonsoir à toutes et à tous. Bienvenue dans Parlons-en.',
      guest_names=array['Nom fictif'], workflow_state='diffuse', presenter_ready=true,
      live_state='termine', actual_duration_seconds=118
    where conductor_id=first_edition and position=1;
  select jsonb_agg(to_jsonb(s) order by s.position) into old_snapshot
    from public.production_subjects s where s.conductor_id=first_edition;

  result := public.create_production_edition(test_name, date '2099-12-02', actor,
    null, 7260, null, first_edition, true);
  copy_edition := (result->>'id')::uuid;
  if (result->>'source_conductor_id')::uuid is distinct from first_edition
    or (result->>'target_duration_seconds')::integer is distinct from 7260
    or (select count(*) from public.production_subjects where conductor_id=copy_edition) <> 14
    or (select sum(duration_seconds) from public.production_subjects where conductor_id=copy_edition) <> 7200
    or not exists (select from public.production_subjects where conductor_id=copy_edition and position=1
      and script='Bonsoir à toutes et à tous. Bienvenue dans Parlons-en.'
      and guest_names='{}'::text[] and not presenter_ready and workflow_state='a_ecrire'
      and live_state='en_attente' and actual_duration_seconds is null)
    then raise exception 'Copie avec contenu et remise à zéro incorrectes';
  end if;

  update public.production_subjects
    set title='Nouveau lancement', duration_seconds=180, script='Nouveau script', guest_names=array['Nouvel invité']
    where conductor_id=copy_edition and position=1;
  if (select sum(duration_seconds) from public.production_subjects where conductor_id=copy_edition) <> 7260
    or not exists (select from public.production_subjects where conductor_id=copy_edition and position=1
      and title='Nouveau lancement' and script='Nouveau script' and guest_names=array['Nouvel invité'])
    or (select jsonb_agg(to_jsonb(s) order by s.position) from public.production_subjects s
        where s.conductor_id=first_edition) is distinct from old_snapshot
    then raise exception 'La copie ne persiste pas indépendamment de l’original';
  end if;

  result := public.create_production_edition(test_name, date '2099-12-03', actor,
    null, null, null, first_edition, false);
  structure_edition := (result->>'id')::uuid;
  if (result->>'target_duration_seconds')::integer is distinct from 7200
    or (select count(*) from public.production_subjects where conductor_id=structure_edition) <> 14
    or exists(select from public.production_subjects where conductor_id=structure_edition and script <> '')
    then raise exception 'Copie de structure incorrecte';
  end if;
end;
$$;
rollback;
