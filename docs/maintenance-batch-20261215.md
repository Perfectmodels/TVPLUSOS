# Lot de maintenance TV+A OS — 15 décembre 2026

Branche de travail `maintenance-batch-20261215`. Les déploiements Git Vercel sont désactivés pour cette branche seulement. Main reste inchangé. 

## Livraison
1. Valider TypeScript et Next.js dans GitHub Actions.
2. Appliquer les migrations additives 0043 puis 0044 sur le projet Supabase TV+A OS après revue. Elles ont été testées dans une transaction annulée, elles ne sont pas encore installées en production.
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
