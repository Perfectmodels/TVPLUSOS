# TV+A OS — OpusClip Studio (intégration en préparation)

## Périmètre livré sur cette branche

- Nouveau menu **Digital → OpusClip Studio** et page protégée par les rôles du pôle digital.
- API Next.js serveur : état de configuration, comptes sociaux déjà connectés à OpusClip, modèles, création de projets de clips, liste des extraits, publication immédiate, programmation et annulation de programmation.
- Clé API en variable serveur exclusivement ; aucune clé dans le client.
- Suivi en base Supabase des projets et des tentatives de diffusion, y compris l'identifiant de programmation. Conflits/idempotence contre les publications répétées.
- Confirmation explicite, authentification, validation des paramètres, contrôle des comptes/extraits auprès d'OpusClip et restriction des envois aux responsables éditoriaux.
- **Aucun envoi automatique sans validation humaine**. OpusClip exécute les programmations une fois qu'elles sont confirmées par un responsable.

## Préparation avant activation (aucune configuration automatique)

1. Exécuter la migration \`supabase/migrations/0026_opusclip.sql\` dans le projet Supabase de l'environnement visé (après sauvegarde et revue).
2. Dans Vercel, configurer \`OPUSCLIP_API_KEY\` comme variable d'environnement serveur **pour Preview d'abord** (jamais \`NEXT_PUBLIC_*\`). Facultatif : \`OPUSCLIP_ORG_ID\` si plusieurs organisations.
3. Dans le tableau de bord OpusClip, connecter et autoriser les comptes sociaux officiels et définir un brand template TV+.
4. Tester en environnement Preview : récupérer les comptes, créer un projet avec une vidéo autorisée, patienter jusqu'aux clips, visualiser, puis programmer sur un compte de test.
5. Vérifier le résultat **sur la plateforme sociale** et dans OpusClip. Ne promouvoir en production qu'après validation de la direction.

## Comportements et limites

- Sans clé, la page explique que l'intégration est inactive ; aucune requête facturable OpusClip n'est envoyée.
- Sans migration, le serveur informe que le stockage des suivis reste à initialiser.
- Les projets OpusClip peuvent utiliser des crédits. La création exige une case de confirmation spécifique.
- Les comptes sociaux doivent **déjà être reliés dans OpusClip**. L'API ne réalise pas à elle seule l'OAuth des réseaux.
- L'API \`POST /post-tasks\` confirme la remise de la demande à OpusClip, **pas la publication définitive sur le réseau**. Il faut distinguer ces deux états. Les programmations renvoient un identifiant qui permet leur annulation avant l'heure prévue.
- En cas de coupure ou de réponse ambiguë, l'opération est marquée **incertaine** : ne pas répéter automatiquement l'envoi. Vérifier dans OpusClip pour éviter les doublons.
- La récupération des clips est manuelle (« Rafraîchir les extraits »). Pour automatiser la fin de traitement, ajouter ultérieurement un webhook Opus signé et vérifié.
- La publication par cette API concerne les clips OpusClip. Pour les images/textes/articles, conserver le CMS et des connecteurs sociaux adaptés.
- Les statistiques d'audience finales et la synchronisation du statut de publication externe ne sont pas implémentées dans cette étape.
- Les accès et la base sont ceux du projet TV+A OS existant, pas un nouveau service indépendant.

## Référence de la documentation

- https://help.opus.pro/api-reference/quickstart
- https://help.opus.pro/api-reference/endpoints/get-clips
- https://help.opus.pro/api-reference/endpoints/social-posting/schedule-post

**Important :** cette branche ne doit pas être fusionnée ni déployée en production avant recette et autorisation.
