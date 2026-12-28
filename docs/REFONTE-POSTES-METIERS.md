# TV+ AOS — Référentiel des postes métiers

Refonte approuvée le 28 décembre 2026. Vingt fonctions sont regroupées dans cinq services. Le référentiel unique est `lib/role-catalog.ts` (intitulé, service, rattachement, missions et outils). Les routes des postes restent `/roles/<clé>` et les anciens codes métiers sont conservés.

## Comptes
- Fonction principale : pilote la destination après connexion ; fonctions complémentaires : sélection explicite, droits cumulés. Le service et le rattachement découlent du référentiel.
- Activation distincte des fonctions. Privilège technique administrateur explicite et séparé ; RH découle de la fonction Responsable RH.
- L'état legacy `profiles.role` reste une projection compatible avec les politiques RLS et les anciens appels. `tv_sync_account_v2` enregistre les paramètres atomiquement et protège le dernier administrateur actif. Les contrôles privés ne sont accessibles qu'au serveur.
- Aucune réattribution automatique de personnel, aucune suppression ou réinitialisation de comptes lors de la migration. Les affectations doivent correspondre aux fonctions réellement exercées.

## Postes
Les outils de production, conducteur, prompteur, JRI, archives, CMS, diffusion et planning restent les véritables composants opérationnels. Le composant du poste privilégie l'outil métier, le registre associé et les priorités de la journée. Les chiffres de démonstration des anciens référentiels sont retirés. Les informations de service/hiérarchie sont affichées dans le poste et le formulaire.

Les chefs de la rédaction, production et Web affectent des tâches à leurs équipes directes ; les collaborateurs accèdent au registre de leurs tâches. Les API ne confondent jamais supervision du registre avec accès au tableau de bord ou aux fonctions du subordonné. La Direction consulte les bilans plutôt que les dossiers RH/juridiques privés.

Le chef Web supervise la fiche des 45 créneaux, affecte les créneaux à des comptes actifs, vérifie les preuves et transmet les bilans. Les rédacteurs et CM peuvent modifier les champs de réalisation uniquement sur leurs créneaux affectés. Un CM ne valide pas ses contenus ; il peut consigner une publication déjà validée. Le rédacteur Web crée et modifie ses articles avant validation, sans accès à la publication finale. Le documentaliste peut indexer, sans privilège éditorial général.

Les données provenant d'intégrations non configurées (audience externe, encodeurs, déploiements) restent indiquées non vérifiées ; aucun chiffre n'est simulé. Les registres de tâches sont opérationnels, mais ne sont pas des intégrations temps réel de logiciels externes.

## Déploiement
1. Vérifier le build et les tests, la prévisualisation Vercel et le commit exact.
2. Attendre l'absence de direct actif. Appliquer la migration additive sur le projet Supabase de TV+ AOS, vérifier contraintes et privilèges du RPC.
3. Publier le commit testé après le planning quotidien (PR précédent). Vérifier les routes publiques et le refus des API anonymes.
4. Contrôler le parcours authentifié avec les comptes autorisés sans créer d'opérations fictives en production.
