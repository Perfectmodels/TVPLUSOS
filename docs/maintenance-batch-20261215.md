# Lot de maintenance TV+A OS — 15 décembre 2026

Branche de travail `maintenance-batch-20261215`. Les déploiements Git Vercel sont désactivés pour cette branche seulement. Main reste inchangé. 

## Livraison
1. Valider TypeScript et Next.js dans GitHub Actions.
2. Appliquer la migration additive 0043 sur le projet Supabase TV+A OS après revue. Elle a été testée dans une transaction annulée, elle n'est pas encore installée en production.
3. Fusionner le lot une seule fois sur main pour un déploiement groupé.
4. Vérifier sur une édition de test : versions manuelle et automatique, affectation de mission à un reportage/duplex, indexation d'une archive avec une seule référence, lecture de l'historique.

## Choix de sécurité
- Les versions sont consultables par la rédaction autorisée. Aucun remplacement ou restauration automatique d'une édition active.
- Les décisions passent en cours à la création d'une mission, puis exécutées lorsque celle-ci est validée. Les décisions annulées ne sont pas modifiées.
- La mission peut rester indépendante ; une mission liée à un responsable disposant d'un compte associé doit être affectée à ce compte ou laissée à affecter.
- Une archive exige au moins une référence valide, pas trois. Le téléversement vidéo reste hors périmètre de ce lot.
- Aucun SMS, message public, sondage ou compte réel créé lors des tests.
