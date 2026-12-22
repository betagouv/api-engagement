# Vidéos dans les actualités (cadrage)

Ajouter du contenu vidéo aux actualités gérées dans Strapi. Les vidéos et les articles sont agrégés dans une seule liste (`/actualites`) et dans le bloc d'actualités de l'accueil.

## Décisions

- **Un seul type de contenu** : on garde la collection `article` (identifiant d'API inchangé, pas de migration) et on ajoute un champ `kind` (`article` | `video`, défaut `article`). Une liste, une pagination, un sitemap, un slug unique.
- **Vidéos verticales (9:16) uniquement.** Pas de champ d'orientation.
- **Pas de lecture automatique**, ni sur la page, ni depuis la modale.
- **Pas d'audiodescription** pour le moment. À reconsidérer si une vidéo porte de l'information uniquement visuelle (RGAA 4.5 à 4.8).
- **Pas de filtre article / vidéo** : un badge et la durée sur la carte suffisent.
- **Fichier WebVTT (`.vtt`) obligatoire** : source unique du transcript et des sous-titres.
- **Case « Sous-titres incrustés »** : cochée, le `.vtt` ne sert qu'au transcript ; décochée, il est aussi affiché comme sous-titres.
- **Panneau « Contrôles » identique à info.gouv.fr** : Lecture, Activer le son, Vidéo précédente, Vidéo suivante, Retour 2 s, Avancer 2 s.
- **Stockage** : bucket Scaleway Object Storage existant (fr-par), mp4 simple (pas de HLS). Pas de YouTube ni Vimeo (souveraineté, pas de cookies tiers).

## Modèle Strapi

`article` :
- `kind` : énumération `article` | `video`, défaut `article` (traiter `null` comme `article` pour les lignes existantes).
- `blocks` : n'est plus obligatoire dans le schéma ; obligatoire pour un article (validation), facultatif pour une vidéo (texte sous le lecteur).
- `video` : composant unique, non répétable :
  - `file` : mp4, obligatoire ;
  - `captions` : `.vtt`, obligatoire ;
  - `burnedInSubtitles` : booléen ;
  - `durationSeconds` : obligatoire (affichée sur la carte, rendue côté serveur).
- Le titre, le `chapeau` (description repliable « Détails »), la `cover` (poster), les tags et le SEO sont ceux de l'article.
- Validation à la publication, côté serveur : un article a au moins un bloc, une vidéo a un fichier, un `.vtt` et une durée. Point d'entrée à regarder : `cms/src/rejection.ts`.
- Ne pas oublier : `record-locking` et le seed.

## Plateform

- **Page** `/actualites/<slug>` : même route que l'article ; `blog-article.tsx` affiche le lecteur si `kind = video`. Titre = unique `h1`.
- **`VideoPlayer`** : `<video>` sans contrôles natifs, barre faite de vrais `<button>` et d'un `<input type="range">` (lecture, progression, temps, copier le lien, son), accessible au clavier.
- **Transcript** : le `.vtt` est lu côté serveur ; panneau horodaté (composant DSFR de transcription), ligne courante en `aria-current="true"` pendant la lecture (pas d'`aria-live`), lien de téléchargement TXT généré par une route `/actualites/<slug>/transcription.txt`.
- **Sous-titres** : si `burnedInSubtitles` est faux, `<track kind="subtitles">` affiché, avec un bouton « Sous-titres » dans « Contrôles » ; sinon aucun `<track>` (éviter le double affichage).
- **Vidéo précédente / suivante** : parcourent les seules vidéos, par date de publication ; requête légère (slug et titre) mise en cache comme le reste.
- **Modale** `<dialog>` natif depuis la liste et le bloc « Toute l'actualité » : l'URL de la page reçoit `?video=<slug>` (Précédent ferme la modale, l'adresse avec le paramètre rouvre la même vidéo), Échap ferme, retour du focus sur la carte. Le lien direct reste la page `/actualites/<slug>` (celle que copie le lecteur) ; sans JavaScript, la carte y mène. Données du lecteur : `/actualites/<slug>/video.json`.
- **Cartes** : `ArticleCard` reçoit l'icône de lecture, le badge et la durée ; le bloc `blog/latest-articles.tsx` n'est aujourd'hui que sur les pages d'article : l'ajouter à l'accueil (maquette) est une décision à part.
- **SEO** : JSON-LD `VideoObject`, sitemap, plan du site.

## Accessibilité (RGAA thème 4)

- Transcript textuel : fourni par le `.vtt` (4.1).
- Sous-titres synchronisés : incrustés ou `<track>` (4.3) ; à faire confirmer par l'auditeur pour le cas incrusté.
- Pas de lecture automatique (4.10) ; commandes au clavier (4.13) ; compatibilité avec les technologies d'assistance (4.2).
- À tester : Chrome, Firefox, Safari, VoiceOver.

## Médias

- Ré-encodage une fois avant l'upload (Strapi ne transcode pas) : H.264/AAC, mp4 `faststart`, 720×1280, environ 2 à 4 Mbit/s ; commande `ffmpeg` à documenter dans `cms/README.md`.
- À vérifier : limite de taille d'upload (`strapi::body`), limite de requête des Serverless Containers Scaleway, CSP `media-src` côté plateform et côté admin, coût de sortie du bucket (CDN éventuel).

## Découpage

1. **CMS** : `kind`, composant `video`, validation, config d'upload, seed, doc ffmpeg.
2. **Lecteur et page** : `VideoPlayer`, panneau de transcript synchronisé, route TXT, JSON-LD, page vidéo.
3. **Modale et agrégation** : modale, cartes vidéo (liste et accueil), vidéo précédente / suivante, sitemap.

## Points ouverts

- **Production des `.vtt`** : il faut savoir si le prestataire les livre. Sinon, développer un outil ou un process pour les produire (transcription automatique puis relecture humaine). Pistes à étudier : un script `cms/scripts/` (fichier mp4 en entrée, `.vtt` en sortie), avec un moteur de transcription local (Whisper) ou une API française (Albert, déjà utilisée pour l'enrichissement des missions : à vérifier qu'elle expose la transcription audio). Ce chantier est hors des trois PR ci-dessus.
- **Sous-titres incrustés** : confirmer avec le prestataire si ses vidéos en ont (sur info.gouv.fr, ils sont incrustés : aucun `<track>`, aucun `.vtt` chargé).
- **Contenu exact du panneau « Contrôles »** dans la maquette : non visible, aligné sur info.gouv par décision.
- **Détail des cartes** (badge, durée, icône) sur l'accueil : non lu dans les maquettes.

## Références

- Maquettes Figma (TrouveTaMission) : modale (`13288-114154`, `13288-115475`), accueil avec modale (`13171-124537`), transcript (`13288-115019`, `13288-118775`).
- Référence de comportement : `https://www.info.gouv.fr/videos`.
