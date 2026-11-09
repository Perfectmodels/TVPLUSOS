# Audit navigation et tableau de bord — 9 novembre 2026

## Périmètre

Parcours : session → menu → page autorisée → API → Supabase → affichage et actions métier. Base de travail synchronisée avec le commit de production `b47edfb` avant corrections. Les ajouts locaux de suivi rédactionnel et du répertoire ont été conservés.

## Constat et corrections

| Constat | Correction |
| --- | --- |
| La copie locale était en retard sur la production ; des correctifs mobiles existaient déjà en ligne | Synchronisation préalable, conservation de l'empilement mobile et du bouton à gauche |
| Administrateur accepté dans un espace métier côté UI mais refusé par l'API sans fonction métier supplémentaire | Règle administrateur alignée dans `authorizeWorkspace` ; comptes en attente et rôles incompatibles toujours refusés |
| Le logo menait au tableau de bord de direction, inaccessible à certains profils | Accueil `/dashboard` adapté à la fonction ; outils métier et compteurs personnels pour les collaborateurs |
| Rubriques de navigation repliées sur l'accueil | Espaces ouverts par défaut, repli indépendamment contrôlable, sélection active exacte et liens vers les nouveaux modules |
| Refus d'accès représenté par un chargement suivi d'une redirection | État explicite avec retour vers le tableau de bord |
| Session, profil et requêtes sans délai d'expiration | Délais bornés, messages de récupération et relance ; lecture du profil indépendante de l'affichage des équipes |
| Rechargements de session simultanés et réponses tardives après déconnexion | Chargement mutualisé et invalidation de génération à la purge du compte |
| Reconnexion au focus pouvant masquer une page déjà chargée | La page reste affichée une fois le profil connu ; appels d'auth différés hors du callback |
| Widgets ouvrant et fermant le même canal temps réel séparément | Une souscription partagée, callbacks à jour, fermeture après le dernier consommateur |
| Une seule source défaillante supprimait tout le tableau d'indicateurs | Résultat partiel et avertissement par source ; panne totale restant une erreur |
| Absence de graphiques dans le tableau global | Histogrammes de répartition des éléments et d'avancement des sujets ; aucune série fictive |
| Un chargement de production échoué affichait des zéros de repli | Valeur indisponible distincte d'un zéro réel |

## Vérification de la base et de la production avant correctif

Accès aux données réalisé côté serveur avec les variables d'environnement existantes, sans exposition des clés.

- 138 éléments de veille, 135 contenus CMS.
- Aucun conducteur ni sujet de production enregistré au moment du contrôle.
- Présence des tables `newsroom_items`, profils, équipes, invités et alertes.
- Vue connectée de production confirmant les compteurs de veille et CMS, les formulaires de conférence et les états vides de production.
- Pas d'erreur serveur récente remontée par l'outil Vercel au moment du contrôle. Cela ne constitue pas une absence prouvée d'erreurs navigateur.

## Vérifications automatiques

`node --test tests/*.test.cjs` : 19 tests réussis, dont permissions API administrateur et refus, métriques partielles et personnelles, chargement dédoublonné, déconnexion, expiration, destinations du menu et mutualisation temps réel. Les huit tests du suivi rédactionnel couvrent les objectifs et dates.

`npm run build` : compilation de production réussie. Avertissements existants sur les images natives et la configuration `metadataBase`.

## Recette complémentaire

Vérifier après publication : menu mobile à 390 px, ouverture de chaque espace, rechargement d'une page, formulaire CRUD et persistance d'une donnée de recette, archivage de cette donnée, graphiques et messages réseau. Les essais fonctionnels réalisés devront être consignés séparément ; les tests unitaires ne valent pas recette complète du conducteur, du direct ou de toutes les intégrations.
