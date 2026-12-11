// Modèles de page de la bibliothèque « Composants du CMS » (onglet « Modèles de page ») : ce que chaque route de plateform
// affiche autour des blocs. Schéma filaire, pas un vrai rendu : à mettre à jour quand la mise en page d'une route change.
// `source` : « champs » (saisis dans Strapi), « auto » (calculé ou en dur dans plateform), « blocs » (zone dynamique `blocks`).
export type CmsTemplateZone = { label: string; source: "champs" | "auto" | "blocs"; fields?: string[]; detail: string };

export type CmsPageTemplate = {
  id: string;
  label: string;
  // Dossier du content-type dans cms/src/api (champs lus dans son schéma) ; null : page sans content-type.
  contentType: string | null;
  url: string;
  // Page réelle à ouvrir pour voir le modèle rempli.
  example: string | null;
  description: string;
  zones: CmsTemplateZone[];
};

export const CMS_PAGE_TEMPLATES: CmsPageTemplate[] = [
  {
    id: "page",
    label: "Page",
    contentType: "page",
    url: "/<slug>",
    example: "/education",
    description: "Landing ou page éditoriale : uniquement des blocs, empilés en pleine largeur. Aucun sommaire ni contenu automatique.",
    zones: [
      {
        label: "Titre de la page",
        source: "champs",
        fields: ["title"],
        detail: "Affiché seulement si la page n'a ni bloc Hero ni fiche mission : sinon, c'est le bloc qui porte le titre de niveau 1.",
      },
      { label: "Blocs", source: "blocs", fields: ["blocks"], detail: "Tous les blocs, Hero compris, dans l'ordre de la zone." },
    ],
  },
  {
    id: "article",
    label: "Article",
    contentType: "article",
    url: "/actualites/<slug>",
    example: "/actualites",
    description: "Article de blog : un en-tête fixe, l'image, puis les blocs dans une colonne de lecture. Pas de bloc Hero : le titre de l'article est l'unique titre de niveau 1.",
    zones: [
      {
        label: "En-tête",
        source: "champs",
        fields: ["tags", "title", "chapeau"],
        detail: "Fil d'Ariane (Accueil › Les articles › titre), catégories, titre et chapeau sur fond crème.",
      },
      { label: "Image", source: "champs", fields: ["cover"], detail: "Décorative, en haut de l'article et en vignette dans la liste." },
      { label: "Blocs", source: "blocs", fields: ["blocks"], detail: "Les blocs de l'article, sauf le Hero." },
      { label: "Partage et date", source: "auto", detail: "Bouton de partage et « Mis à jour le », calculé à chaque enregistrement." },
      { label: "Derniers articles", source: "auto", detail: "Carrousel des articles les plus récents." },
    ],
  },
  {
    id: "blog",
    label: "Liste des actualités",
    contentType: null,
    url: "/actualites et /actualites/categorie/<slug>",
    example: "/actualites",
    description: "Liste des articles publiés. Le titre et le sous-titre sont écrits dans plateform : ils ne se modifient pas dans Strapi.",
    zones: [
      { label: "En-tête", source: "auto", detail: "Fil d'Ariane, titre et sous-titre (textes en dur dans plateform)." },
      { label: "Filtres", source: "auto", detail: "Une pastille par catégorie (Tag) qui a des articles publiés." },
      {
        label: "Cartes des articles",
        source: "auto",
        fields: ["cover", "title", "chapeau", "tags", "publicationDate"],
        detail: "Une carte par article publié (champs de l'article), du plus récent au plus ancien.",
      },
      { label: "Pagination", source: "auto", detail: "Au-delà d'une page d'articles." },
    ],
  },
  {
    id: "dispositif",
    label: "Dispositif",
    contentType: "dispositif",
    url: "/dispositifs/<slug>",
    example: "/dispositifs/service-civique",
    description:
      "Page d'un dispositif : un hero et des chiffres clés fixes, un sommaire automatique, puis les blocs. Les titres de niveau 2 (titres de bloc, « Titre 1 » du texte) forment le sommaire.",
    zones: [
      {
        label: "Hero",
        source: "champs",
        fields: ["name", "title", "chapeau", "heroImage", "heroImageMobile"],
        detail: "Fil d'Ariane (Accueil › Les dispositifs › nom), titre et chapeau, visuel à droite (sous le texte sur mobile).",
      },
      { label: "Chiffres clés", source: "champs", fields: ["keyFigures"], detail: "Grille de 3 cartes, carrousel sur mobile." },
      {
        label: "Sommaire",
        source: "auto",
        detail: "Liste des titres de niveau 2 des blocs : colonne collante à gauche des blocs sur ordinateur, repliable au-dessus sur mobile et tablette.",
      },
      {
        label: "Blocs",
        source: "blocs",
        fields: ["blocks"],
        detail: "Les blocs du dispositif, sauf le Hero. Les encarts (missions en encart, bandeau d'action) n'entrent pas dans le sommaire.",
      },
      { label: "Découvre aussi", source: "auto", fields: ["logo", "name", "cardDescription"], detail: "Les autres dispositifs publiés, dans leur ordre (champ order)." },
      { label: "Appel au quiz", source: "auto", fields: ["ctaLabel"], detail: "Bandeau final vers le quiz ; libellé du bouton personnalisable." },
    ],
  },
  {
    id: "dispositifs",
    label: "Page Dispositifs",
    contentType: "dispositifs-page",
    url: "/dispositifs",
    example: "/dispositifs",
    description: "Liste des dispositifs. Tant que la Page Dispositifs n'est pas publiée, l'adresse répond 404.",
    zones: [
      { label: "En-tête", source: "champs", fields: ["title", "subtitle"], detail: "Fil d'Ariane, titre et texte d'introduction sur fond crème." },
      {
        label: "Cartes des dispositifs",
        source: "auto",
        fields: ["cardImage", "name", "cardDescription", "cardTags"],
        detail: "Une carte par dispositif publié (champs du dispositif), dans l'ordre du champ order.",
      },
      { label: "Tuile quiz", source: "champs", fields: ["quizTitle", "quizText", "quizCtaLabel"], detail: "Dernière tuile de la grille, vers le quiz." },
      { label: "Newsletter", source: "auto", detail: "Inscription à la newsletter (textes en dur dans plateform)." },
    ],
  },
];
