# TV+A OS — Centre de contrôle administrateur

Implémentation issue de la proposition du 9 novembre 2026.

## Navigation et accueil

Neuf espaces : Vue générale, Rédaction, Production, Antenne, Digital, Médiathèque, Collaborateurs, Rapports et Administration système. Les sous-menus s'ouvrent à la demande ; la section active s'ouvre à l'arrivée sur une page. Sur ordinateur, la barre latérale mesure 250 px et peut se réduire à 76 px ; sur mobile, elle reste un volet à gauche. La préférence de réduction est conservée sur l'appareil.

L'accueil administrateur est distinct de l'accueil de direction. Ses six cartes ouvrent les listes ou modules concernés : sujets actifs, émissions du jour, validations, collaborateurs, retards et incidents. Les données proviennent de Supabase avec contrôle administrateur dans les API.

Les dossiers du suivi rédactionnel et les sujets des conducteurs restent des registres distincts. Le compteur de sujets additionne leurs dossiers actifs, sans prétendre dédoublonner les sujets saisis deux fois. Le graphique de pipeline porte exclusivement sur les sujets des conducteurs et identifie ce périmètre.

## Pages livrées

| Page | Fonction |
| --- | --- |
| `/dashboard` pour un administrateur | Six indicateurs, pipeline, programmation du jour, priorités, journal et services |
| `/administration/actions` | Validations, comptes en attente, retards et incidents |
| `/administration/dossiers` | Listes filtrées, tri par titre/date et pagination par source |
| `/administration/recherche` | Recherche dans les noms des comptes et les titres des émissions, sujets et contenus CMS |
| `/administration/activite` | Journal administratif paginé |
| `/administration/notifications` | Notifications du compte, filtrage et marquage en lecture |
| `/administration/permissions` | Fonctions existantes et matrice des accès aux modules appliqués |
| `/administration/systeme` | Configuration observée et contrôles des services |
| `/admin` | Création par invitation et modification des comptes et fonctions existantes |

Les actions d'édition, validation et publication restent dans les modules métier ; le centre de contrôle sert de point d'entrée et de supervision. Les liens Conférences, Décisions et Missions ouvrent les onglets correspondants du module de gouvernance existant.

Les filtres et six vues enregistrables sont conservés par compte et par mode sur l'appareil. Ils ne sont pas partagés entre collaborateurs et ne constituent pas une table de configuration serveur. Une indisponibilité du stockage local ne bloque pas la lecture des données.

## Supervision

- Base : contrôle réel de lecture du référentiel.
- Stockage : contrôle réel de l'inventaire des espaces, sans prétendre valider les transferts ou le transcodage.
- Veille : dernière réception observée ; statut du planificateur non instrumenté.
- IA : présence de configuration seulement ; aucune requête facturable de contrôle n'est envoyée.
- Connecteurs sociaux et sauvegardes : état explicitement non vérifié.
- Aucune clé ou valeur secrète n'est renvoyée au navigateur.

## Limites et extensions du document proposé

La matrice actuelle décrit l'accès aux modules. Les permissions par action restent vérifiées dans les API existantes et ne sont pas modifiables par huit interrupteurs indépendants. La création de fonctions personnalisées et l'introduction du niveau superadministrateur nécessitent une migration du modèle d'autorisation et une recette dédiée ; aucun compte n'est élevé automatiquement à un nouveau privilège.

Les fiches d'émission complètes, épisodes autonomes, modèles de conducteurs, planning des équipements, statistiques externes, gestion avancée des sessions, expiration/relance des invitations et réglage des automatisations ne sont pas annoncés comme livrés par cette refonte. Les interfaces actuelles continuent de gérer leurs opérations déjà disponibles.

Les horaires et responsables de la grille ne sont pas inventés lorsque le conducteur ne fournit qu'une date. Les états vides, les erreurs et les données indisponibles sont distincts des zéros réels.

## Recette

Tests ciblés sur l'accès administrateur, les sources filtrées, la pagination, la date des émissions, les recherches vides, les sources en échec, la non-exposition des secrets, les neuf sections de navigation et les préférences corrompues. La recette navigateur doit compléter ces tests : rétraction du menu, sous-menus, clic sur les cartes, recherche, filtres/vues, journal, notifications et rendu mobile.


## Publication et recette du 9 novembre 2026

Le commit 3916690 a été publié sur main après autorisation explicite. Le correctif de liaison des alertes 474dba6 est également en production (déploiement dpl_AQXq99ZNHMRBuNZyRhEufBrRLcDK, état READY, alias tvplusos.vercel.app).

- 30 tests automatisés réussis et build de production réussi.
- Vue générale connectée vérifiée avec 2 collaborateurs et 1 incident actif.
- Réduction du menu de 250 à 76 px, puis redéploiement à l’ouverture d’une section : vérifiés.
- Carte Incidents vers sa liste filtrée : vérifiée.
- Vue Incidents enregistrée, conservée après rechargement et rappelée après un changement de filtre : vérifiée.
- Recherche Gabon : 23 résultats, 20 en première page puis 3 en seconde page ; tri par titre vérifié.
- Quatre onglets de configuration : ouverts et contrôlés sans erreur métier.
- Le lien vers le traitement opérationnel des alertes ouvre désormais /production/supervision ; destination protégée et présence de la page vérifiées par test et build. Son dernier contrôle visuel après le correctif reste à reprendre.
- La connexion au navigateur de recette a été interrompue pendant les contrôles complémentaires de la matrice, des notifications et du rendu mobile. Ces derniers parcours ne sont pas déclarés vérifiés visuellement.
