# Instructions agent (API Engagement / `cms`)

Ce fichier décrit uniquement les conventions spécifiques à `cms/`. Les règles globales (langue, git, sécurité, PR) restent définies dans l'`AGENTS.md` à la racine du dépôt.

## Rôle

CMS headless **Strapi 5 (Community)** + Postgres (dédié en local, base `cms` de l'instance core sur Scaleway), pour construire les landing pages de `plateform/` à partir de blocs. Projet Node **autonome** : pas un workspace npm racine (Strapi épingle ses propres dépendances), avec son `package-lock.json`. Déployé sur Scaleway via `terraform/cms.tf` (désactivé par défaut, cf. `README.md`).

## Périmètre et fichiers à ne pas modifier

En plus des exclusions racine, ne pas éditer/committer `dist/`, `build/`, `.strapi/`, `.tmp/`, `types/generated/` (générés) ni `public/uploads/` (médias).

## Structure

- `config/*.ts` : serveur (proxy/URL publique), base (SSL), admin, middlewares (CSP), plugins (médias sur Object Storage quand `CMS_MEDIA_BUCKET` est défini). Secrets via variables d'environnement (valeurs de dev locales dans `docker-compose.yml`).
- `src/api/page/` : content-type `page` (brouillon/publié) + routes/contrôleur/service par défaut. Une landing est une page qui utilise des blocs de campagne ; les blocs génériques (`rich-text`, `image`) servent aux pages éditoriales.
- `src/api/article/`, `src/api/tag/` : blog. `article` (brouillon/publié, URL `/actualites/<slug>`) a les mêmes blocs que `page` **sauf `blocks.hero`** (le titre de l'article est l'unique h1) ; titre limité à 72 caractères, chapeau à 500 (la carte réserve la place de 3 lignes de titre et 5 de texte, et tronque au-delà) ; `featured` (« À la une ») : les articles cochés alimentent la section d'actualité de l'accueil (3 maximum, les plus récents ; aucun coché : les 3 derniers publiés), et `src/index.ts` (bootstrap) en fait une colonne de la liste et le place sous le titre dans l'édition, une seule fois ; sa cover, décorative (pas de texte alternatif exigé), ne sert qu'aux cartes (et de poster pour une vidéo) ; `kind` (`article` par défaut, `null` vaut article) distingue un article d'une **vidéo** (composant `items.video` : mp4, `.vtt` obligatoire, case « sous-titres incrustés », durée), règles de publication dans `src/api/article/validation.ts` (`register.ts`, `npm run check`), cf. `README.md` › Vidéos ; `tag` (many-to-many, URL de filtre `/actualites/categorie/<slug>`). Titre, sous-titre et SEO de la page liste `/actualites` sont en dur dans plateform (pas de content-type). Un nouveau bloc ajouté à `page/schema.json` doit l'être aussi à `article/schema.json` et `dispositif/schema.json` (hors `hero`).
- `src/api/dispositif/` : dispositifs d'engagement (brouillon/publié). Une carte de la liste `/dispositifs` (champs `card*`, triée par `order`) et une page `/dispositifs/<slug>` : hero et chiffres clés (`items.key-figure`) sont des champs du dispositif, puis les mêmes blocs que les articles. Le sommaire est calculé par plateform à partir des titres de niveau 2 ; « Découvre aussi » liste les autres dispositifs publiés. Les textes de la page liste (titre, sous-titre, tuile quiz, SEO) sont le type unique `src/api/dispositifs-page/` (hors historique : la restauration ne gère que les collections) ; tant qu'il n'est pas publié, `/dispositifs` répond 404. Contenu de référence : `seed/dispositifs/` (le Service Civique seulement, les autres sont saisis dans l'admin) et `seed/dispositifs-page.json` (option `--dispositifs` de `seed:pages` et `seed:remote`, la page liste n'est seedée que sans slug).
- `src/api/navigation/` : navigation principale du header (type unique, brouillon/publié, `items` de `items.nav-link`, 2 niveaux avec `items.nav-sublink`). Une entrée est un lien (page, article, dispositif ou URL) ou déplie un sous-menu, jamais les deux ; règles dans `validation.ts` (appliquées par `register.ts`, middleware du Document Service : un lifecycle de base ne voit pas les champs des composants). Non publiée ou vide : plateform n'affiche aucune navigation. Elle est aussi masquée sur le quiz, les résultats, la fiche mission (adresse, cf. `plateform/app/utils/navigation.ts`) et sur les pages dont `hideNavigation` est coché (`page`, décoché par défaut). Rendu : `plateform/app/components/layout/{header,main-navigation}.tsx`, résolution des URL dans `plateform/app/utils/navigation.ts`. Composants conçus pour être réutilisés par un futur footer.
- `src/content-structure/groups.json` : dossiers de la barre latérale du Content Manager (Actualités : article, tag ; Pages : page, collection ; Dispositifs : dispositif). Un nouveau type de contenu visible reste hors dossier tant qu'il n'y est pas ajouté.
- `src/history.ts` + `src/api/page-version/` : historique des pages, articles et dispositifs (instantané à chaque enregistrement, hors `collection` et `tags`) ; `src/admin/components/page-history.tsx` : panneau de restauration dans l'édition. Les redirections d'anciens slugs (`src/slug-redirects.ts`) ne concernent que les pages.
- `src/components/blocks/` : les sections qu'un éditeur ajoute à une page (zone dynamique `blocks`) ; `src/components/items/` : les éléments répétables à l'intérieur d'un bloc (carte, étape, partenaire…), jamais ajoutés seuls à une page.
- `Dockerfile` (dev) et `Dockerfile.production` (image déployée : build, non-root, port 8080).
- `scripts/seed.ts` : seed de **dev uniquement** (jeton de lecture de plateform et collections, pas de page). Refuse de tourner en production.
- `scripts/seed-pages.ts` : seed de **dev uniquement** des pages décrites en JSON dans `seed/pages/` (une par fichier ; médias `{ "upload": "…" }` lus dans `seed/images/`). Refuse de tourner en production.

## Contrat avec plateform

- Les schémas JSON de `src/**` sont la **source de vérité** du contenu.
- Les types lus par plateform vivent dans `plateform/app/types/cms.ts` (pas dans `@engagement/dto` : `cms/` n'en dépend pas) : tout changement de bloc ou de champ doit y être répercuté **dans la même PR**.
- Rendu côté plateform : `plateform/app/routes/blog-article.tsx` (route `/actualites/:slug`, articles), `plateform/app/routes/blog.tsx` (liste `/actualites` et catégorie `/actualites/categorie/<slug>`), `plateform/app/routes/dispositifs.tsx` et `dispositif.tsx` (liste `/dispositifs` et page `/dispositifs/<slug>`) et `plateform/app/routes/cms-page.tsx` (route splat `*`, slug à la racine ; premiers segments réservés dans `src/api/page/reserved-slugs.ts`), `plateform/app/components/cms/index.tsx` (registre bloc → composant), `plateform/app/components/cms/rich-text.tsx` (texte riche) et `plateform/app/services/cms.server.ts` (requête, cache 60 s et `POPULATE` par bloc).

## Conventions

- Dépendances : versions **exactes** dans `package.json` (pas de `^` ni `~`), lockfile à jour.
- TypeScript (TS 5.9, version embarquée par Strapi, pas la 6.0 du reste du dépôt), ESLint et Prettier alignés sur le reste du dépôt (config Prettier racine, `printWidth: 180`).
- Ajouter un bloc : schéma JSON dans `blocks/` (+ son élément dans `items/` s'il contient une liste) et entrée dans `page/schema.json` → type dans `plateform/app/types/cms.ts` → `POPULATE` → cas dans le registre plateform (voir `README.md`).
- Preview des brouillons via `admin.preview` (`config/admin.ts`) + `?preview=<CMS_PREVIEW_SECRET>` côté plateform ; sinon plateform ne lit que le contenu publié. Le contenu se crée dans l'admin ; le seed ne sert qu'au développement local.
- Textes éditoriaux : texte brut avec micro-balisage (`==surlignage==`, `[libellé](/chemin)`), jamais de HTML.
- Scope de commit : `cms`.

## Commandes

Depuis `cms/` (ou dans le conteneur : `docker compose exec cms npm run <script>`) :

- Développement : `npm run dev` (admin sur `http://localhost:1337/admin`)
- Typecheck : `npm run typecheck` (génère les types Strapi puis `tsc`)
- Lint : `npm run lint`
- Format : `npm run prettier`
- Seed (dev) : `npm run seed` (jeton de lecture, collections)
- Seed des pages (dev) : `npm run seed:pages` (toutes les pages de `seed/pages/`) ou `npm run seed:pages -- <slug>` (une seule)

Strapi redémarre à chaque modification de fichier dans `cms/` (mode `develop`).
