# TV+A OS

TV+A OS est le système de travail éditorial et audiovisuel de TV+ Afrique. Le dépôt conserve le socle historique de gestion des équipes, du pointage, des accès et des workflows de production, et évolue vers des espaces éditoriaux interconnectés.

## Stack

- Next.js 14 / React 18 / TypeScript
- Tailwind CSS
- Supabase Auth + PostgreSQL
- Zustand pour l'état partagé côté client
- Déploiement Vercel

## Espaces fonctionnels cibles

Les espaces doivent partager les mêmes objets métier et les mêmes règles d'accès :

- **TV+A Veille** : sources, détection, vérification, alertes et rattachement aux sujets.
- **TV+A Editorial** : conférences de rédaction, sujets, angles, décisions et affectations.
- **TV+A Production** : scripts, séquences, invités, médias et conducteurs.
- **TV+A Antenne** : conducteur opérationnel, versions, minutage réel, incidents et historique de diffusion.
- **TV+A Digital** : déclinaisons par plateforme, validation, programmation, publication et statistiques.
- **TV+A Archives** : conservation, indexation, droits, sensibilité, recherche et réutilisation tracée.
- **TV+A Pilotage** : indicateurs, rapports, alertes et supervision transversale.
- **TV+A IA / Gateway** : capacités contextuelles et intégrations techniques à développer dans des étapes dédiées.
- **Équipes & Administration** : comptes, rôles, pointage et gestion opérationnelle existants.

Le mobile est une expérience métier à part entière : tâches terrain, consultation rapide, validation, notifications, saisie média et accès aux conducteurs doivent être adaptés au rôle.

## Configuration Supabase

- Configurez `.env.local` à partir de `.env.example`.
- `SUPABASE_SERVICE_ROLE_KEY` est une clé secrète réservée aux routes serveur ; ne la préfixez jamais par `NEXT_PUBLIC_`.
- Pour une nouvelle base, exécutez `supabase/setup.sql`, puis appliquez les migrations non déjà incluses dans ce script, dans l'ordre : `0006_editorial_os_modules.sql`, `0006_editorial_intake.sql`, puis `0007_event_subject_link.sql` à `0015_server_validated_actions.sql`.
- Pour une base déjà initialisée, vérifiez l'état réel du schéma avant d'appliquer les migrations manquantes. La séquence complète commence par `0003_server_managed_profiles.sql`, `0004_role_workspaces.sql`, `0005_production_workflows.sql`, puis les migrations éditoriales et antenne ci-dessus.
- Les deux migrations préfixées `0006` sont conservées pour compatibilité avec les installations existantes. Si vous gérez l'historique avec Supabase CLI, attribuez-leur des versions uniques avant d'utiliser `db push`.
- Ces migrations ajoutent le cycle éditorial, la gouvernance, le numérique, les archives, le cumul des fonctions, les notifications, le conducteur antenne et les mutations serveur des équipes/pointages. Elles sont additives et ne suppriment pas les tables historiques.
- Les tables réservées au rôle serveur doivent être consultées via les routes serveur authentifiées. Ces routes doivent vérifier le rôle, l'affectation et le périmètre d'accès avant toute lecture ou écriture.
- Depuis `/admin`, attribuez un niveau d'accès et une ou plusieurs fonctions métier à chaque compte actif. Les comptes en attente peuvent rester sans métier jusqu'à leur validation.
- Renseignez `GUEST_QR_SECRET` avec une valeur aléatoire secrète de 32 caractères minimum. Les QR invités sont signés côté serveur, expirent après 24 h et sont invalidés à chaque régénération.
- Dans Supabase Auth, activez la protection contre les mots de passe compromis (Leaked Password Protection).
- Après les migrations de durcissement `0012` et `0013`, relancez le Database Linter.
- Appliquez `0015_server_validated_actions.sql` pour activer les validations transactionnelles du pointage côté serveur.
- Les tables d’audit et de production sans politiques RLS sont volontairement réservées à `service_role` ;
  les lectures/écritures passent par les routes serveur authentifiées.
- Voir `docs/ETAT-IMPLEMENTATION.md` pour le périmètre livré et les limites fonctionnelles actuelles.

**Important :** l'ajout d'une migration dans le dépôt ne l'applique pas automatiquement à Supabase. Ne l'exécutez qu'après sauvegarde et vérification de la base ciblée.

## Suivi opérationnel de la rédaction

Le module `/redaction/suivi` ajoute les propositions et affectations, le parcours horodaté terrain → montage → habillage → publication, les objectifs JRI et présentateur, ainsi que le bilan digital par format. Son activation nécessite le script additif `supabase/newsroom.sql`. Voir `docs/SUIVI-REDACTION.md` pour les accès, règles de comptage et limites d'intégration avec le CMS et les conducteurs.

## Refonte V2 — conducteurs

Sur une base de test uniquement, après les migrations historiques jusqu'à 0020, vérifier et appliquer les migrations V2 manquantes : `0016_conductor_reuse.sql`, puis `0021_conductor_atomic_reorder.sql` (respecter l'ordre des dépendances et vérifier les numéros déjà utilisés). Ne pas les appliquer sur la production sans validation.

- La duplication conserve les titres, types, durées et ordre, mais réinitialise scripts, invités, affectations et état antenne.
- L'ajout d'une séquence est sérialisé par conducteur ; la réorganisation utilise une transaction RPC réservée au serveur et refuse les ordres obsolètes ou les modifications pendant une séquence à l'antenne.
- Le nouvel endpoint de réorganisation remplace les écritures individuelles de position. La migration 0021 est indispensable avant de tester ce parcours.
- Exécuter `supabase/tests/0016_conductor_reuse.sql` et `supabase/tests/0021_conductor_atomic_reorder.sql` sur une base jetable migrée avec un utilisateur auth de test ; les fixtures sont annulées par ROLLBACK. Les tests SQL ne remplacent pas une vérification de concurrence sur deux connexions ni les tests navigateur.

### Modèles d’émissions et duplication (V2)

Appliquer ensuite `0022_conductor_program_templates.sql` sur la base de test. Cette migration est nécessaire pour la création et la lecture des éditions depuis l’interface V2. Les dix modèles dans `lib/conductor-templates.ts` incluent les huit émissions du seeder Laravel et Parlons-en / Le 12’45 ; les durées non confirmées sont des propositions modifiables. Une nouvelle édition peut partir d’un modèle, d’une copie ou d’un conducteur vierge. Une copie conserve les titres, types, durées et ordre ; les scripts, angles et notes de régie sont conservés sur option. Les invités et affectations sont à confirmer de nouveau ; les états de diffusion sont réinitialisés. La durée cible modifiée lors d’une duplication ne redimensionne pas automatiquement les séquences copiées.

Validation : `node --test tests/conductor-templates.test.cjs` après installation des dépendances, puis `supabase/tests/0022_conductor_program_templates.sql` sur base jetable. Tester aussi création, duplication, édition et conflit de date depuis le navigateur. Aucun test de production.

## Développement

Les exigences et priorités fonctionnelles sont regroupées dans `docs/CAHIER-DES-CHARGES-2.0.md`. L'audit de navigation et ses vérifications sont consignés dans `docs/AUDIT-NAVIGATION-2026-11-09.md`.

```bash
npm install
npm run dev
npm run build
```

## Déploiement

Les commits sur la branche connectée déclenchent les déploiements Vercel. Vérifier le résultat du build et tester les parcours avant de considérer une version comme validée en production.
