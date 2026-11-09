# Suivi de rédaction et de production digitale

Le module `/redaction/suivi` complète les conférences, le CMS et les conducteurs existants.

## Activation

La base ciblée par `.env.local` est `dgxfiagqjgwdqmywrztm`. L'accès REST via la clé serveur a été vérifié. Lors du contrôle complémentaire du 9 novembre 2026, la table `newsroom_items` est présente et accessible, avec zéro sujet. Le script ci-dessous reste destiné aux nouvelles installations ; ne pas le réexécuter sur cette table existante.

Exécuter une fois `supabase/newsroom.sql` dans l'éditeur SQL de ce projet, après sauvegarde. Le script est transactionnel et additif. Il ne remplace aucune table existante. Les clés publishable/anon/service_role ne donnent pas à elles seules accès à l'éditeur SQL ou à la Management API. Aucune clé n'a été copiée dans le code ou dans ce document.

Contrôles après application :

```sql
select tablename, rowsecurity from pg_tables
where schemaname = 'public' and tablename in ('newsroom_items', 'newsroom_stage_events');
select tgname from pg_trigger
where tgrelid = 'public.newsroom_items'::regclass and not tgisinternal;
select has_table_privilege('anon', 'public.newsroom_items', 'SELECT') as anon_access,
       has_table_privilege('authenticated', 'public.newsroom_items', 'UPDATE') as direct_update;
```

Les deux tables doivent avoir RLS activé, deux triggers doivent être présents, et les deux accès directs doivent être faux.

## Profils et objectifs

Les comptes et fonctions métier sont gérés depuis `/admin`. La fonction `journaliste` correspond ici aux JRI ; `presentateur` active l'objectif cabine. Les comptes peuvent cumuler les deux fonctions et donc les deux objectifs.

- JRI : 2 propositions antenne par jour, comptées à la date réelle de proposition et au nom de leur auteur. Une affectation par le chef d'édition ne crée pas de proposition au nom du destinataire.
- Présentateur : 1 sujet cabine présenté par jour, compté à la confirmation définitive par le chef d'édition.
- Les totaux d'affectation et de publication restent séparés des objectifs. Une publication tardive compte au jour où elle est confirmée, même si le sujet avait été planifié la veille.
- Les journées et heures sont calculées en `Africa/Lagos` (UTC+1).

## Parcours

Proposé → Affecté → Terrain en cours → Retour du terrain → Début du montage → Livré pour habillage → Prêt à publier → Publié.

Les articles, sujets cabine, sondages, « Ça alors », questions du jour et quiz passent d'Affecté à Prêt à publier / présenter. L'affectation peut être rattachée à une conférence et un conducteur d'émission existants. Ce rattachement n'ajoute pas automatiquement une ligne au conducteur antenne.

Les triggers PostgreSQL enregistrent chaque étape dans la même transaction que le changement de statut, avec heure serveur et acteur. Les retours en arrière et sauts d'étape sont refusés. Un numéro de version refuse les modifications concurrentes obsolètes (HTTP 409).

## Digital

Types : article, réel, no comment, enquête, reportage, sondage, Ça alors, question du jour, quiz. Chaque contenu possède un titre et un lien HTTP(S) facultatif. Le bilan compte les publications confirmées du jour par type.

Le registre de suivi est distinct des tables du CMS et du calendrier numérique. Il ne publie rien automatiquement et n'importe pas leurs contenus historiques. La rédaction du corps des articles reste dans le CMS.

## Accès

Les routes Next.js authentifient le compte et vérifient ses fonctions. Le chef d'édition, la direction de l'information, le rédacteur en chef et les administrateurs disposent de la vue globale, affectent les sujets et confirment les publications. Les journalistes, correspondants, présentateurs et community managers consultent leurs propositions et affectations. Seul le responsable affecté ou un manager peut faire progresser un sujet. La confirmation finale reste réservée au management éditorial.

Les tables n'accordent aucun accès direct aux rôles `anon` ou `authenticated`. La clé `service_role` reste exclusivement dans les routes serveur. Le journal ne dispose pas de droits de mise à jour ou de suppression pour ce rôle.

## Limites

La sélection d'une journée refuse un résultat de 1 000 sujets ou plus pour éviter un bilan tronqué. Les compteurs portent sur les sujets enregistrés dans le module ; les objectifs ne tiennent pas encore compte des congés ou jours non travaillés. Aucun déploiement ni changement de base n'est effectué par le simple ajout de ces fichiers.
