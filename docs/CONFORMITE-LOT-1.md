# Lot 1 — Continuité opérationnelle
Cette branche réutilise les tables os_incidents et os_reports de 0006_editorial_os_modules.sql. Elle ne modifie ni le schéma, ni les données existantes, ni les équipements.

- Registre des incidents : signalement, consultation limitée à l'auteur ou au responsable habilité, sécurité/données réservées aux administrateurs et à l'auteur en lecture, transitions contrôlées, affectation à soi, résolution obligatoire, contrôle de concurrence et notification interne générique des administrateurs pour la gravité critique. La notification est best-effort et son échec est signalé. L'historique immuable des changements, l'attribution à un autre responsable, les rapports d'incident et les escalades restent à compléter.
- Passations : consignes datées, tranche sortante/entrante, instantané borné des missions globales ouvertes et validation humaine horodatée. Les quatre tranches de référence sont fixes ; l'association des missions aux tranches, le responsable et l'accusé de réception de l'équipe suivante restent à construire.
- Pas de connecteurs sociaux, d'accès hors ligne complet, de transcodage audiovisuel ou de multi-tenant activés par ce lot.

## Recette avant fusion
1. Vérifier que les deux tables existent dans la base de recette et que les rôles anon/authenticated n'ont aucun accès direct.
2. Exécuter npm ci, npx tsc --noEmit, npm run build et node --test tests/operational-continuity.test.cjs.
3. Avec un compte journaliste, créer un incident, vérifier qu'un autre journaliste ne le voit pas ; tester les refus directs d'API.
4. Avec un chef d'édition, qualifier, s'affecter, démarrer, résoudre avec justification, clôturer et rouvrir. Tester le refus d'une modification concurrente et d'un incident de sécurité par le chef.
5. Avec un administrateur, vérifier l'alerte critique sans détail sensible. Vérifier qu'une panne de notification n'est pas annoncée comme une livraison réussie.
6. Avec un responsable éditorial, enregistrer une passation, valider, recharger et vérifier l'instantané. Tester la limite de 100 missions et l'accès refusé pour un compte restreint.
7. Ne pas fusionner avant validation CI et recette. La branche ne modifie pas le schéma ni la production.

## Lot 2 — Recherche documentaire et secours antenne
- Filtres serveur sur personnes et thèmes exacts (tableaux indexés), pays, format et dates, pagination de 50 archives et total réel. Recherche textuelle titre/résumé/pays/format. Ne pas confondre avec la transcription ou la recherche dans les fichiers.
- Export HTML de secours des séquences visibles et des scripts enregistrés, accessible aux rôles habilités à l’écriture ou au présentateur. Chronomètre manuel local, sans réseau, sans commande régie. Export volontaire et avertissement sur la conservation. Ne constitue pas un mode hors ligne collaboratif ni une synchronisation.
- Recette : données réelles en lecture, recherche des archives au-delà de la première page, filtre personne/thème/date, test de modification concurrente des filtres ; ouvrir le HTML sur un poste déconnecté, sélectionner une séquence, démarrer, suspendre, reprendre et réinitialiser. Vérifier les séquences masquées, les textes contenant des balises et les refus d’accès.
