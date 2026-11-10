# TV+A OS – Parité de l’éditeur d’articles TV+ Afrique

## Référence confirmée
Dépôt source du site public : \`Perfectmodels/tvplusafrique\`,
\`components/admin/ArticleEditor.tsx\` (consulté le 10 novembre 2026).

L’éditeur de référence propose :
- colonne principale : **Titre**, **Slug / URL**, **Extrait**, **Contenu HTML** avec barre H2, H3, Paragraphe, Citation, Gras et Lien ;
- colonne latérale : **Publication** (statut, rubrique, auteur, mise en avant), **Couverture** URL/aperçu 16:9 et **Source / lien d’origine** ;
- carte de prévisualisation, comptage des mots et estimation du temps de lecture.

## Éditeur de texte visuel (mise à jour)
- Zone de rédaction unique utilisant **Tiptap** : paragraphes, titres H2/H3, listes et citations gérés directement dans le document, sans champs ni blocs séparés.
- Mise en forme sur sélection : gras, italique, souligné, famille et taille de police, couleur du texte, liens, alignement, annuler et rétablir.
- L’enregistrement continue de conserver un bloc HTML headless JSON. Les autres champs de l’article et le workflow restent inchangés.
- Les documents antérieurs au format blocs sont ouverts dans l’éditeur visuel, puis convertis seulement à la sauvegarde explicite.
- Les dépendances Tiptap sont épinglées, sans chargement CDN. La prévisualisation d’article demeure isolée dans une iframe sandboxée.

## Intégration TV+A OS
- Routes : \`/cms/articles/nouveau\` et \`/cms/articles/[articleId]\`.
- L’éditeur conserve le modèle de données **headless** et le workflow existants de TV+A OS plutôt que de copier la base du site public.
- Corps de l’article en JSON : \`[{"type":"html","content":"<h2>…</h2><p>…</p>"}]\`. Les documents historiques en blocs typés sont lisibles dans l’éditeur et convertis **uniquement lors d’une sauvegarde explicite**.
- API existante \`/api/cms/contents\` étendue par \`byline\`, \`sourceUrl\`, \`coverImageUrl\` et \`featuredMediaId\` ; versions et validation éditoriale conservées.
- L’aperçu HTML est isolé dans une iframe sandboxée, jamais rendu comme HTML injecté dans l’application principale. Les consommateurs headless doivent appliquer leur propre sanitization avant un rendu HTML public.
- Couverture possible par URL ou téléversement sécurisé vers \`cms-media\` via \`/api/cms/media/upload\`.

## Avant de tester les enregistrements
1. Réviser et appliquer \`supabase/migrations/0027_cms_editor_tvplus_parity.sql\` sur la base de test.
2. Vérifier la disponibilité de la migration de stockage \`0025_cms_image_storage.sql\` pour le téléversement.
3. Se connecter avec les rôles journaliste, rédacteur en chef et administrateur.
4. Tester la création d’un brouillon, son ouverture et sa modification, la couverture, le changement de statut, l’historique des versions et la gestion du conflit de modifications concurrentes.
5. Vérifier les affichages mobile et ordinateur et le comportement en cas de coupure réseau.

## Limites intentionnelles
- Cette PR ne fusionne pas les bases de données de TV+A OS et du site TV+ Afrique, et **ne publie aucun article automatiquement sur le site public**.
- La structure et les gestes de saisie sont alignés, mais le workflow de validation de TV+A OS reste plus strict que le statut binaire brouillon/publié du site.
- Une véritable diffusion vers tvplusafrique.com exigera un connecteur dédié et un accord de publication, plus un rendu public HTML assaini.
- Aucune migration n’est exécutée et aucun déploiement en production n’est autorisé par la PR.
