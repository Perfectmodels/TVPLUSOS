# TV+A OS — nouveau socle

Application distincte du socle historique, construite par étapes. Le premier lot pose l’authentification Supabase, le cloisonnement par organisation, les fonctions cumulables, les permissions initiales et l’audit. Les modules éditoriaux viendront dans des migrations et recettes séparées.

## Démarrage local

1. Copier `.env.example` vers `.env.local` et renseigner l’URL Supabase ainsi que la clé publishable.
2. Installer les dépendances avec `npm install`.
3. Lancer `npm run dev`.

La clé `SUPABASE_SERVICE_ROLE_KEY` est réservée aux opérations serveur et n’est pas encore utilisée par l’interface. Ne jamais la préfixer par `NEXT_PUBLIC_`.

## Base de données

La migration `supabase/migrations/0001_foundation.sql` est additive. Elle crée une organisation TV+ Afrique, un modèle de fonctions cumulables et des politiques RLS. Aucun membre ni indicateur d’exemple n’est inséré. Les profils sont créés en attente à l’invitation/inscription. Après avoir invité le premier compte dans Supabase Auth, un propriétaire doit lui attribuer le rôle initial `superadmin` via l’éditeur SQL Supabase, puis l’activer. Aucune identité ou mot de passe par défaut n’est prévu.

## Variables Vercel

Variables côté client : `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Aucune clé secrète n’est nécessaire au rendu client. Ne pas configurer de mise en production avant la recette et l’autorisation de déploiement.

## Périmètre livré dans ce lot

- Connexion par e-mail et mot de passe via Supabase Auth.
- Vérification de session côté serveur et renouvellement des cookies dans middleware.
- Page d’état explicite si Supabase n’est pas configuré.
- Tableau d’accueil alimenté par le profil réel; pas de métriques fictives.
- Schéma d’organisations, profils, rôles, permissions, affectations temporaires et journal d’audit avec RLS.

## À venir

Les espaces veille, rédaction, production, antenne, numérique, archives, direction et administration sont planifiés par phase et ne sont pas présentés comme opérationnels dans ce premier lot.
