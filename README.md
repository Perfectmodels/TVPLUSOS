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
- Pour une nouvelle base, exécutez `supabase/setup.sql`, puis les migrations non déjà incluses dans ce script.
- Pour une base déjà initialisée, vérifiez l'état réel du schéma avant d'appliquer les migrations manquantes, dans l'ordre : `0003_server_managed_profiles.sql`, `0004_role_workspaces.sql`, `0005_production_workflows.sql`, puis `0006_editorial_os_modules.sql`.
- La migration `0006` ajoute les tables communes de veille, réunions éditoriales, affectations, versions de conducteurs, diffusion, médias, publications digitales, archives, incidents, notifications et rapports. Elle est additive et ne supprime pas les tables historiques.
- Les nouvelles tables sont protégées par RLS et réservées au rôle serveur. Les routes API doivent vérifier le rôle, l'affectation et le périmètre d'accès avant toute lecture ou écriture.
- Depuis `/admin`, attribuez un niveau d'accès et un métier à chaque compte actif non administrateur.
- Renseignez `GUEST_QR_SECRET` avec une valeur aléatoire secrète de 32 caractères minimum. Les QR invités sont signés côté serveur, expirent après 24 h et sont invalidés à chaque régénération.

**Important :** l'ajout d'une migration dans le dépôt ne l'applique pas automatiquement à Supabase. Ne l'exécutez qu'après sauvegarde et vérification de la base ciblée.

## Développement

```bash
npm install
npm run dev
npm run build
```

## Déploiement

Les commits sur la branche connectée déclenchent les déploiements Vercel. Vérifier le résultat du build et tester les parcours avant de considérer une version comme validée en production.
