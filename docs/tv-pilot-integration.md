# TV+ Pilot · extension native de TV+ AOS

## Architecture et périmètre

- Entrée `/pilot`, dans le menu et le sélecteur de tableaux de bord AOS. Même session Supabase, interface native, aucune iframe ni seconde connexion.
- Réutilisation de `membres`, `pointages` et `staff_account_links`. Les collaborateurs se créent et se lient uniquement dans AOS. Le pointage n'est pas répliqué ; les états affichés proviennent des arrivées/départs existants.
- Registres nouveaux isolés : `tv_pilot_records`, `tv_pilot_access`, `tv_pilot_audit`. Aucun accès direct des rôles `anon` et `authenticated`, RLS sans politique publique ; les API serveur autorisent chaque action et filtrent les périmètres. Les mutations et écritures de règlement sont transactionnelles, contrôlées par révision.
- Le PDG dispose du pilotage administratif ; RH dispose des dossiers RH ; responsables de rédaction/production/Web de leur service ; salariés du dossier associé et de leurs préparations de paie publiées ; secrétariat des courriers/demandes. Finance et commercial nécessitent une habilitation distincte accordée par le PDG à un compte AOS actif. Le rôle technique `admin` ne donne aucun privilège finance/RH par lui-même.
- Aucune donnée fictive importée, aucun compte créé et aucun transfert de fonds. Paie : préparation, contrôle et validation interne ; règles sociales et fiscales à confirmer. Le registre documentaire conserve les références ; stockage privé des PDF et signatures à finaliser.

## Mise en service sans interrompre l'antenne

1. Valider les droits du PDG et les comptes responsables ; faire une sauvegarde de la base et une recette hors production.
2. Appliquer la migration additive `20261229115852_tvplus_pilot.sql` sur l'environnement de recette. Vérifier les trois nouvelles tables, les droits SQL, les fonctions et l'absence de changement des tables AOS existantes. Ne pas injecter les données de démonstration.
3. Tester les accès de huit profils (PDG, RH, finance, commercial, responsable, salarié, secrétariat, administration technique), la révocation et l'isolation, les cas de pointage, congé, dépenses et créances. Contrôler que l'antenne, la production et le Web restent opérationnels.
4. Appliquer la migration additive sur la base de production uniquement après validation. Fusionner/déployer le code, contrôler la connexion et les routes métier ; attribuer explicitement les habilitations réelles. Ne pas partager les clés de service.

La version Sites autonome reste uniquement un prototype de référence. N'y saisir aucune donnée RH/finance réelle pour éviter des registres concurrents.
