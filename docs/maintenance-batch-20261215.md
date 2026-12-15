# Lot de maintenance TV+A OS — 15 décembre 2026

Branche de travail `maintenance-batch-20261215`. Les déploiements Git Vercel sont désactivés pour cette branche seulement. Main reste inchangé. 

## Livraison
1. Valider TypeScript et Next.js dans GitHub Actions.
2. Appliquer les migrations additives 0043 à 0046 sur le projet Supabase TV+A OS après revue. Elles ont été testées dans une transaction annulée, elles ne sont pas encore installées en production.
3. Fusionner le lot une seule fois sur main pour un déploiement groupé.
4. Vérifier sur une édition de test : versions manuelle et automatique, affectation de mission à un reportage/duplex, indexation d'une archive avec une seule référence, lecture de l'historique.

## Choix de sécurité
- Les versions sont consultables par la rédaction autorisée. Aucun remplacement ou restauration automatique d'une édition active.
- Les décisions passent en cours à la création d'une mission, puis exécutées lorsque celle-ci est validée. Les décisions annulées ne sont pas modifiées.
- La mission peut rester indépendante ; une mission liée à un responsable disposant d'un compte associé doit être affectée à ce compte ou laissée à affecter.
- Une archive exige au moins une référence valide, pas trois. Le téléversement vidéo reste hors périmètre de ce lot.
- Aucun SMS, message public, sondage ou compte réel créé lors des tests.

## Catalogue et demandes d'inscription (0044)
- 13 émissions initiales reprises avec leurs identifiants, alias et horaires existants.
- Administration : /administration/emissions. Création, modification, archivage/réactivation. Pas de suppression des références historiques. Les nouvelles éditions et statistiques lisent le catalogue serveur.
- Formulaire public : /inscription. Limite globale de 25 nouvelles demandes par heure et dédoublonnage des demandes par adresse. Aucune création de compte Auth ni attribution de droits par le public.
- Validation : /administration/inscriptions. L'administrateur vérifie l'identité et la fonction hors plateforme. Une fiche existante est réutilisée sans modification ; une fiche nouvelle est créée seulement après approbation. L'invitation et la liaison du compte confirmé restent des actions distinctes dans la gestion du personnel.
- Limites : les permissions personnalisées et l'isolation multi-organisations nécessitent une refonte coordonnée des API, RLS, écrans et tests. Ne pas fusionner le lot si la CI échoue.

## Restrictions individuelles (0045)
- L’administrateur peut retirer un ou plusieurs des douze accès aux modules par compte actif, avec motif, historique immuable et contrôle de concurrence.
- Aucun droit supplémentaire n’est accordé : les fonctions métier et les vérifications d’action préexistantes restent nécessaires. Les administrateurs et les comptes en attente ne sont pas modifiables par ce mécanisme.
- Les contrôles centraux refusent également les routes partagées déclarant un module restreint. Certaines fonctions transversales (tableau de bord, tâches, annuaire) conservent les règles métier propres à leur périmètre ; tester tous les parcours avant production.
- Nouveau menu Administration système > Permissions personnalisées. Le navigateur ne lit que ses restrictions ; aucune écriture directe depuis le client.
- Pas de création de nouveaux rôles autonomes ni de séparation multi-tenant à ce stade.

## Critères de passage au multi-organisations et Gateway
Ne pas activer une deuxième organisation tant que les tables, RPC, fichiers de stockage, canaux Realtime, jetons publics, cron et toutes les API utilisant service_role ne sont pas systématiquement cloisonnés par organisation. Une simple colonne organization_id ou un filtre client ne constitue pas une isolation. Prévoir une base de recette indépendante, un test de fuite croisée et une stratégie de migration/retour arrière. Le périmètre historique de TV+ Afrique doit rester accessible à ses seuls comptes autorisés. 
Pour Gateway, inventorier les équipements et les protocoles réellement utilisés (régie, prompteur, automation et diffusion). Prévoir des connecteurs nommés par organisation, clés rotatives, opérations en liste blanche, journal d'audit, idempotence, quotas et validation humaine des commandes d'antenne. Aucun connecteur fictif ni commande d'équipement non vérifiée. 
Le lot 0045 ajoute des restrictions de modules, pas des rôles autonomes ni un cloisonnement multi-organisations. Les API composites sont refusées lorsqu'un de leurs modules liés est explicitement restreint. Les droits de RH, pointage, espaces métier et administration sont distincts de ces restrictions.

## Fondations plateforme (0046)
- Modèles de rôles nommés réutilisables : fonctions métier existantes et restrictions. Application explicite, atomique, auditée à un compte actif, avec union des restrictions précédentes. Pas de nouveaux privilèges système ni de propagation automatique lors de l’édition du modèle.
- Registre organisations et entités TV/radio/digital. TV+ Afrique est le seul périmètre opérationnel. Les autres organisations restent en brouillon. Aucun compte, contenu ou équipement historique n’est affecté à une organisation secondaire.
- Gateway : endpoints GET heartbeat et rundown, clé aléatoire de 256 bits enregistrée sous forme de hash, durée 1 à 30 jours, révocation, journal, quota 30/minute, clé limitée à une édition validée de TV+ Afrique. Exclut scripts, invités, contacts et séquences masquées. Aucun ordre de diffusion ni action externe. Exemple : curl -H 'Authorization: Bearer $TVA_GATEWAY_TOKEN' https://v2.tvplusaos.com/api/gateway/rundown (utiliser une variable shell réellement développée, ne jamais copier une clé dans les journaux).
- Recette obligatoire : test authentifié du connecteur depuis un poste de régie de test et vérification des données retournées. Cloisonnement complet multi-tenant et pilotes des équipements restent à réaliser en environnement séparé avant activation.
