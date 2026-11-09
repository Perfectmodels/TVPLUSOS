# Espace Community Manager / Pôle digital

Implémentation du 9 novembre 2026 à partir de la proposition fournie.

Le compte Community Manager ouvre « Mon espace digital ». Les autres profils conservent leur accueil ; le centre digital reste accessible par /numerique. La navigation du Community Manager regroupe rédaction, studio/calendrier, CMS et archives.

## Fonctionnement livré

- Quatre compteurs calculés sur les publications visibles : préparation (y compris corrections), validation, programmation et publication confirmée.
- Calendrier jour/semaine/mois en UTC+1, Kanban, filtre plateforme, détection de deux publications au même horaire sur une même plateforme ; accès aux actions depuis une carte.
- Statistiques de volumes par plateforme, sans audiences ni engagements inventés.
- Onze trames rédactionnelles : alerte, 60 secondes, explication, verbatim, récap, vrai/faux, chiffre, info positive, ça alors, reportage, portrait.
- Création de déclinaisons à partir des événements validés et sujets livrés/diffusés, avec reprise du titre et du texte/angle, conservation des identifiants sources. Pas de nouvelle base de sujets.
- Modification des brouillons et dates ; le texte approuvé modifié repasse en validation. Transitions contrôlées côté serveur et filtrées dans l’interface. Contrôle concurrent par updated_at.
- Sept contrôles attestés avant validation, enregistrés dans la note de suivi avec le validateur et son horodatage ; il s’agit d’attestations humaines, pas d’une analyse automatique des fichiers.
- Confirmation de publication réservée au responsable éditorial, exigeant une case explicite et un lien public HTTP(S). La programmation est un planning interne et ne déclenche aucun envoi externe.
- CMS ouvert aux Community Managers : création, rédaction, téléversement d’images et soumission de leurs propres articles. Consultation limitée à leurs contenus, validation/publication et archivage réservés aux droits éditoriaux existants. Le cumul des fonctions est conservé.
- États de chargement, erreur récupérable et listes vides explicites.

## Périmètre restant à connecter

Les connecteurs sociaux, statistiques des fournisseurs, envois/reprises automatiques, workflows d’échecs fournisseurs, découpage vidéo avec timecodes, campagnes, glisser-déposer du calendrier, sauvegarde automatique ne sont pas encore implémentés. La gestion détaillée des autorisations de réutilisation d’un sujet nécessite des champs et règles supplémentaires ; une source livrée ne constitue pas à elle seule une autorisation de droits. La validation digitale finale reste distincte.

Les listes actuelles restent limitées à 200 publications actives et 200 sources de chaque type par chargement. Les compteurs et statistiques décrivent cette liste, pas une audience globale. Les modèles sont des trames de texte ; le format ne dispose pas encore d’une colonne persistée permettant de filtrer le calendrier par format.

## Recette

Tests : node --test tests/digital-workflow.test.cjs. Ils couvrent fuseau horaire, compteurs, transitions, cumul de fonctions et appels PATCH du serveur (confirmation/lien obligatoires, invalidation de validation et date requise). Vérifier également l’interface sur un compte CM et sur un responsable avant mise en production.

## Vérification effectuée

48 tests réussis dans le checkout isolé, dont 18 pour le digital et les permissions CMS. Compilation de production réussie. Lecture Supabase réelle : schéma des trois sources vérifié, zéro publication, zéro événement validé et zéro sujet livré/diffusé au moment du contrôle. La recette navigateur authentifiée reste à effectuer : le service de navigateur intégré ne répondait pas.
