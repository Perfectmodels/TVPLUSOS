# TV+A OS — Cahier des charges opérationnel 2.0

Version de travail du 9 novembre 2026, issue des propositions de la rédaction. Ce document distingue les exigences de recette des capacités effectivement vérifiées. Aucun chiffre illustratif ne constitue une donnée métier.

## 1. Objectif

Relier la chaîne veille → sujet → production → conducteur → diffusion → publication autour d'un compte unique par collaborateur et du cumul des fonctions. Priorité à la stabilité du travail quotidien avant les extensions de médiathèque et d'IA.

## 2. Espaces de travail

| Espace | Opérations attendues | Route ou périmètre existant |
| --- | --- | --- |
| Rédaction | Veille, sujets, conférences, décisions et affectations | `/veille`, `/redaction`, `/redaction/suivi`, `/redaction/repertoire` |
| Production | Terrain, retour, montage, habillage, contrôles et validation | `/production/edition`, suivi rédactionnel |
| Antenne | Émissions, conducteurs, invités et direct | `/production/conducteurs`, `/production/presentateur`, `/production/invites` |
| Digital | CMS, publications par plateforme et programmation | `/cms`, `/numerique` |
| Médiathèque | Archives, médias, métadonnées et recherche | `/archives` ; fonctions avancées à spécifier |
| Direction | Activité, indicateurs, retards et rapports | `/dashboard`, `/rapports` |
| Administration | Équipes, présences, comptes et permissions | `/equipes`, `/pointage`, `/admin` |
| Configuration | Paramètres, intégrations et sécurité | Extension à spécifier ; aucune entrée vide à afficher |

Le menu n'affiche que les outils autorisés. Les mêmes permissions sont contrôlées dans les API. Un accès refusé affiche une explication, avec un retour vers le tableau de bord personnel.

## 3. Accueil par fonction

- Un collaborateur voit ses indicateurs, ses affectations et les accès à ses opérations métier.
- La direction dispose d'une vue globale de supervision et de graphiques reliés aux données réelles.
- L'accueil personnel privilégie les sujets, les validations attendues, les échéances et les émissions concernées ; la file de priorités unifiée reste une extension à relier aux différents objets.
- Les valeurs fictives du brief (08 sujets, 03 validations, etc.) ne doivent jamais être utilisées comme valeurs de production.
- Les erreurs de source sont distinguées des zéros réels. Une panne partielle ne supprime pas les autres indicateurs.

## 4. Catalogue des évolutions

| Fonction | Exigences | Priorité |
| --- | --- | --- |
| Veille intelligente | Collecte automatique, classement, dédoublonnage, regroupement par événement, validation et conversion sans ressaisie | P0 pour la chaîne existante ; enrichissements P1 |
| Production | Workflow interactif, auteur et heure à chaque étape, documents et décisions, contrôle des transitions et conflits | P0 |
| Conducteur | Séquences réordonnables, durées, chronométrage, collaboration, retards, versions et interface régie | P0 |
| Émissions | Fiches avec équipes, présentateurs, périodicité, durée, épisodes, invités et modèles de conducteurs | P1 |
| Studio digital | Sujets validés liés au CMS, calendrier, visuels et déclinaisons ; diffusion externe selon les API disponibles | P1 |
| Annuaire professionnel | Profils, fonctions, émissions et disponibilités ; validation interne des personnes recensées | P1 |
| Planning | Émissions, tournages, équipes, plateaux et équipements ; détection des conflits | P1 |
| Conférence numérique | Ordre du jour, décisions, responsables, échéances et comptes rendus vérifiables | P0/P1 |
| Médiathèque avancée | Prévisualisation, métadonnées, droits, transcription et recherche | P2 |
| Assistant IA | Angles, vérification assistée, scripts, résumés et adaptations ; validation humaine | P2 |
| Notifications | Alertes ciblées, rappels, validations, changements de conducteur et incidents | P1 |
| Reporting | Indicateurs par équipe, émission, production, publication et retard | P1 |
| Administration opérationnelle | Présences, absences, disponibilités et affectations ; évaluations encadrées | P1/P2 |
| Contrôle qualité | Champs, fichiers, validations, durées et disponibilité avant diffusion | P0/P1 |
| Terrain/faible connexion | Brouillons locaux, synchronisation différée, compression et reprise d'envoi | P1 |

## 5. Workflows et objectifs

Le parcours cible comprend proposition, affectation, terrain, dérushage, montage, contrôle, validation, prêt à diffuser et diffusion. Le suivi local dispose actuellement d'un parcours avec retour terrain et habillage. L'unification des statuts entre les sujets de production, le suivi rédactionnel, le CMS et le digital nécessite une évolution dédiée et une migration compatible ; les libellés cibles ne prouvent pas leur implémentation.

- JRI : au moins deux propositions par jour, attribuées à l'auteur réel de la proposition.
- Présentateur : un sujet cabine présenté par jour, avec confirmation finale.
- Chef d'édition : affectation, supervision et validation dans son périmètre.
- Horodatage serveur, auteur des changements et contrôle des modifications concurrentes.
- Les articles, réels, no comment, enquêtes, reportages, sondages, Ça alors, questions du jour et quiz restent identifiables par format.

## 6. Qualité technique

| Domaine | Critère de recette |
| --- | --- |
| Navigation | Menu mobile à gauche, contenu dans la largeur de l'écran, fermeture après navigation, clavier et retour navigateur utilisables |
| Chargement | Chaque requête aboutit à des données, un état vide explicite ou une erreur avec récupération |
| Actions | Aucun bouton visible sans action implémentée ; confirmation serveur avant d'annoncer un succès |
| Permissions | Tests positifs et négatifs des rôles, administrateurs et comptes en attente ; contrôle côté serveur |
| Session | Chargements dédoublonnés, déconnexion purgeant l'état, absence de restauration d'un ancien compte |
| Collaboration | Canal partagé, invalidation ciblée, contrôle de version et gestion des conflits |
| Performance | Mesurer temps d'authentification, API, chargement et action ; plafonds initiaux côté client et objectifs de latence à fixer après mesure |
| Résilience | États d'erreur des pages et du shell, sauvegardes et restauration à tester, supervision et retour arrière documenté |
| Médias | Stockage objet distinct des métadonnées SQL, accès contrôlé, limites et reprise d'envoi à définir |
| Exploitation | Suivi des coûts de calcul, stockage, trafic, API et traitements externes |

## 7. Fiches de recette obligatoires

Pour chaque module : rôle, prérequis, action UI, requête API, écriture attendue, résultat après rechargement, scénario refusé et scénario d'échec réseau. Noter séparément « implémenté », « testé automatiquement », « vérifié avec les données réelles » et « à vérifier ».

### Conducteur

1. Créer une émission et son conducteur.
2. Ajouter et réordonner les séquences.
3. Associer un sujet validé.
4. Vérifier les durées calculées.
5. Démarrer, arrêter et réinitialiser le chronomètre.
6. Vérifier les changements entre deux utilisateurs autorisés.
7. Restaurer une version précédente.
8. Simuler une erreur et vérifier la récupération sans écran blanc.
9. Consulter l'historique.

Cette liste n'est pas une déclaration de validation des neuf scénarios.

## 8. Livraison progressive

- P0 : stabilisation navigation, session et actions CRUD ; cohérence des permissions ; production et chronométrage.
- P1 : espaces métier, annuaire validé, planning et liaison rédaction/antenne/digital.
- P2 : médiathèque avancée, automatisations, IA et intégrations régie.

Les futures parties détailleront base de données/API, gouvernance éditoriale, sécurité et continuité, assurance qualité, maintenance, commercialisation et gestion multi-organisations. L'isolation multi-organisations n'est pas considérée comme livrée par ce document.
