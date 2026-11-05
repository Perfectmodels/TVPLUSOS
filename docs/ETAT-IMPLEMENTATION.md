# État d’implémentation TV+A OS

Ce document distingue les flux déjà présents des objectifs qui restent à livrer. Une page ou une table n’est pas considérée comme une intégration externe fonctionnelle si aucun connecteur n’est configuré.

## Flux implémentés

- Comptes Supabase, administration des accès, journal des changements de profil et fonctions métier cumulables.
- Création, modification et retrait des membres via API serveur, avec validation des champs et journal d’activité.
- Équipes, pointage et espaces de travail par fonction.
- Veille, registre des sources, niveaux de fiabilité, confidentialité par alias et journal des vérifications.
- Création d’événements depuis plusieurs éléments de veille, conférences, participants, décisions, missions et tâches.
- Liaison événement → sujet du conducteur, avec attribution JRI et rôles de production.
- Conducteurs, timeline, scripts présentateur, contrôle manuel du direct (top, fin, séquence sautée et durée réelle) et parcours invité avec QR et scans contrôlés.
- Brouillons numériques par plateforme, validation humaine, programmation et consignation manuelle de publication.
- Index documentaire, métadonnées, droits, liens de stockage et recherche textuelle.
- Rapports internes agrégés par période, basés sur les enregistrements de la plateforme.
- Notifications internes ciblées pour les conférences, décisions, missions, tâches et validations numériques, avec compteur non lu et actualisation temps réel.
- Pointage d’arrivée/départ contrôlé côté base avec verrouillage transactionnel, ordre des pointages et identité du pointeur.

## Limites fonctionnelles actuelles

- Les publications ne sont pas envoyées automatiquement vers les plateformes sociales; aucun connecteur n’est configuré.
- Les archives indexent les métadonnées et des liens; il n’y a pas encore de dépôt/transcodage de médias ni de recherche plein texte dans les fichiers.
- Les statistiques sociales/audience ne sont pas récupérées depuis les plateformes.
- Les notifications sont internes uniquement; les envois e-mail/SMS/push et rappels automatiques d’échéance restent à développer. Les alertes de production restent manuelles.
- Le direct est piloté manuellement dans TV+A OS; aucun retour automatique d’équipement, de régie ou de plateforme n’est branché.
- Les fonctions métier sont cumulables, mais leurs permissions restent définies dans le code et ne sont pas encore administrables par configuration.
- Le déploiement multi-organisation/multi-média, le mode hors connexion, les langues multiples, TV+A IA et TV+A Gateway restent à développer.

## Migration Supabase

Après `supabase/setup.sql` ou les migrations historiques déjà appliquées, exécuter dans l’ordre les migrations `0006` à `0015`. La migration `0010_cumulative_functions.sql` ajoute les fonctions cumulables, `0011_notifications.sql` les notifications, `0012_harden_security_definer_functions.sql` durcit les fonctions, `0013_rls_and_fk_indexes.sql` optimise les politiques RLS et indexe les clés étrangères, `0014_live_rundown.sql` ajoute le contrôle manuel du direct, et `0015_server_validated_actions.sql` ajoute le pointage transactionnel.

La migration `0012` retire l’exécution REST des fonctions `SECURITY DEFINER` exposées et déplace `role_courant()` dans `tvplus_private`, un schéma qui ne doit pas être ajouté aux schémas exposés de l’API Supabase. Les tables d’audit sans policy restent volontairement inaccessibles aux rôles clients et sont lues par les routes serveur avec `service_role`. La protection contre les mots de passe compromis doit être activée séparément dans Supabase Auth.

La migration `0013` consolide les policies de lecture de `profiles` et de `membres`, encapsule les appels d’authentification en sous-requête et ajoute des index sur les clés étrangères signalées. Les alertes `unused_index` sont des `INFO` normales tant que la base n’a pas reçu assez de trafic; les index ne doivent pas être supprimés sur cette seule base.
