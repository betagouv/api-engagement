import type { NewsletterListChoice } from "@engagement/dto";

import type { CmsPartnerKey } from "~/config/cms-partners";

// Page composée de blocs (landing, page éditoriale…), éditée dans le CMS (Strapi, `cms/`) et lue par plateform.
// Types propres à plateform (`cms/` n'en dépend pas). Les schémas Strapi (`cms/src/**`) restent la source de vérité :
// tout changement de bloc ou de champ doit être répercuté ici.
export type CmsMedia = {
  url: string;
  alternativeText: string | null;
  width: number | null;
  height: number | null;
  // Légende saisie dans la médiathèque.
  caption?: string | null;
};

// Pastille du hero : `icon` est le nom d'une icône DSFR sans le préfixe `fr-icon-` (ex. `team-line`).
export type CmsHeroTag = { icon: string; color: "bleu" | "vert" | "caramel" | "rose" | "jaune"; label: string };

export type CmsMissionSlot = {
  dispositif: string | null;
  domaineEngagement: string | null;
};

// Texte riche de l'éditeur « Blocks » de Strapi (sous-ensemble géré : pas de tableaux).
export type CmsTextNode = { type: "text"; text: string; bold?: boolean; italic?: boolean; underline?: boolean; strikethrough?: boolean; code?: boolean };
export type CmsLinkNode = { type: "link"; url: string; children: CmsTextNode[] };
export type CmsInlineNode = CmsTextNode | CmsLinkNode;
// Une sous-liste (`indentLevel` > 0) est un enfant de la liste, à côté de ses éléments.
export type CmsListNode = { type: "list"; format: "ordered" | "unordered"; indentLevel?: number; children: (CmsListItemNode | CmsListNode)[] };
export type CmsListItemNode = { type: "list-item"; children: (CmsInlineNode | CmsListNode)[] };
export type CmsRichTextNode =
  | { type: "paragraph"; children: CmsInlineNode[] }
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; children: CmsInlineNode[] }
  | { type: "quote"; children: CmsInlineNode[] }
  | { type: "code"; children: CmsTextNode[] }
  | CmsListNode
  | { type: "image"; image: CmsMedia; children: CmsTextNode[] };

export type CmsHighlightColor = "jaune" | "vert";

export type CmsBlock =
  | {
      __component: "blocks.hero";
      badge?: string | null;
      kicker?: string | null;
      background?: "creme" | "galet" | null;
      title: string;
      description: string;
      tags: CmsHeroTag[];
      primaryLabel: string | null;
      primaryUrl: string | null;
      secondaryLabel: string | null;
      secondaryUrl: string | null;
      hint: string | null;
      // Recherche par adresse à la place des boutons : ouvre la mission de ce dispositif la plus proche de l'adresse choisie.
      searchDispositif?: string | null;
      image: CmsMedia | null;
      imageTablette?: CmsMedia | null;
      imageMobile: CmsMedia | null;
    }
  | {
      __component: "blocks.missions";
      title: string;
      description: string | null;
      slots: CmsMissionSlot[];
      fillWithRandom: boolean;
      examples: boolean;
      emailButton?: boolean | null;
      trancheAge?: string | null;
      ctaLabel?: string | null;
      ctaUrl?: string | null;
      background: "creme" | "galet";
      layout?: "carrousel" | "encart" | null;
    }
  | { __component: "blocks.mission-detail"; missionId: string; backUrl: string | null }
  | { __component: "blocks.rich-text"; title: string | null; highlightColor?: CmsHighlightColor | null; body: CmsRichTextNode[] }
  | { __component: "blocks.checklist"; title: string; highlightColor?: CmsHighlightColor | null; items: { label: string; detail: string | null }[] }
  | {
      __component: "blocks.table";
      caption: string;
      columns: { label: string; icon: string | null }[];
      rows: { label: string; sublabel: string | null; url: string | null; icon: string | null; cells: string }[];
    }
  | { __component: "blocks.callout"; icon: string; text: CmsRichTextNode[] }
  | { __component: "blocks.cta-banner"; title: string; text: string | null; ctaLabel: string; ctaUrl: string | null }
  | {
      __component: "blocks.quote";
      layout?: "carte" | "filet" | null;
      icon?: string | null;
      quotes: { quote: string; author: string; role: string | null; photo: CmsMedia | null }[];
    }
  | { __component: "blocks.image"; image: CmsMedia; caption: string | null }
  | {
      __component: "blocks.etapes";
      description?: string | null;
      items: { icon: string; title: string; description: string; linkLabel?: string | null; linkUrl?: string | null }[];
      ctaLabel?: string | null;
      ctaUrl?: string | null;
    }
  | {
      __component: "blocks.benefits";
      title: string;
      intro: string | null;
      benefits: { emoji: string; label: string }[];
      newsletterTitle: string | null;
      newsletterText: string | null;
      newsletterEmailPlaceholder?: string | null;
      newsletterHint?: string | null;
      newsletterSuccess?: string | null;
    }
  | { __component: "blocks.cards"; title: string; cards: { icon: string; title: string; points: string }[] }
  | { __component: "blocks.stories"; title: string; intro: string | null; stories: { image: CmsMedia; domain: string; story: string; publisher: string; logo: CmsMedia }[] }
  | { __component: "blocks.testimonials"; testimonials: { image: CmsMedia; quote: string; name: string; role: string }[] }
  | { __component: "blocks.faq"; title: string; intro: string | null; questions: { icon: string; question: string; answer: string }[] }
  | {
      __component: "blocks.accordion";
      title: string;
      align?: "centre" | "gauche" | null;
      questions: { question: string; answer: CmsRichTextNode[] }[];
      linkLabel: string | null;
      linkUrl: string | null;
      teamPhotos: CmsMedia[] | null;
    }
  | { __component: "blocks.newsletter"; title: string; subtitle: string; ctaText: string; hintText: string }
  | {
      __component: "blocks.missions-browser";
      dispositifs: string[] | null;
      domainesEngagement: string[] | null;
      departements: string[] | null;
      prioriteActivites?: string[] | null;
      prioriteDomaines?: string[] | null;
      alertCard?: boolean | null;
    }
  | { __component: "blocks.quote-wall"; title: string; quotes: { quote: string; name: string; role: string; image: CmsMedia }[]; ctaLabel?: string | null; ctaUrl?: string | null }
  | { __component: "blocks.partners"; title: string; partners: { partner: CmsPartnerKey; description: string | null }[] };

export type CmsPage = {
  title: string;
  slug: string;
  // Classement dans l'admin, non utilisé au rendu : absent tant que la relation n'est pas peuplée.
  collection?: { name: string } | null;
  seoTitle: string;
  seoDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  noindex: boolean;
  // Masque la navigation du header sur cette page (affichée par défaut).
  hideNavigation?: boolean;
  ctaLabel: string | null;
  // Listes alimentées par les inscriptions faites sur la page ; vide : newsletter seule.
  listesNewsletter?: NewsletterListChoice | null;
  blocks: CmsBlock[];
};

// Tag d'article : filtre de /actualites et URL /actualites/categorie/<slug>.
export type CmsTag = { name: string; slug: string };

// Fichier d'un contenu de type vidéo (vertical 9:16). `captions` est un .vtt : source du transcript et, si `burnedInSubtitles` est faux, des sous-titres.
export type CmsVideo = {
  file: CmsMedia | null;
  captions: CmsMedia | null;
  burnedInSubtitles: boolean;
  durationSeconds: number | null;
};

export type CmsArticleKind = "article" | "video";

// Article de blog ou vidéo (/actualites/<slug>) : mêmes blocs que les pages, sans hero (le titre est l'unique h1).
export type CmsArticle = {
  title: string;
  slug: string;
  // `null` (articles antérieurs au champ) vaut « article ».
  kind?: CmsArticleKind | null;
  // Renseigné pour une vidéo seulement (à peupler : cf. `POPULATE`).
  video?: CmsVideo | null;
  chapeau: string;
  // Obligatoire à la publication seulement : null dans l'aperçu d'un brouillon.
  cover: CmsMedia | null;
  // « À la une » : présent sur la page d'accueil.
  featured: boolean;
  // Date de première publication (AAAA-MM-JJ) : trie la liste. « Mis à jour le » vient de `updatedAt`.
  publicationDate: string;
  updatedAt: string;
  tags: CmsTag[];
  seoTitle: string | null;
  seoDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  noindex: boolean;
  ctaLabel: string | null;
  listesNewsletter?: NewsletterListChoice | null;
  // Facultatifs pour une vidéo.
  blocks: CmsBlock[];
};

// Chiffre clé d'un dispositif : `icon` est le nom d'un pictogramme DSFR (cf. `PICTOGRAMS`).
export type CmsKeyFigure = { icon: string; value: string; detail: string | null };

// Dispositif d'engagement : carte de /dispositifs et page /dispositifs/<slug> (hero et chiffres clés en champs, puis les blocs).
export type CmsDispositif = {
  name: string;
  slug: string;
  order: number;
  // Obligatoire à la publication seulement : null dans l'aperçu d'un brouillon.
  cardImage: CmsMedia | null;
  cardDescription: string;
  // Une pastille par ligne.
  cardTags: string | null;
  logo: CmsMedia | null;
  title: string;
  chapeau: string;
  heroImage: CmsMedia | null;
  heroImageMobile: CmsMedia | null;
  keyFigures: CmsKeyFigure[];
  updatedAt: string;
  seoTitle: string | null;
  seoDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  noindex: boolean;
  ctaLabel: string | null;
  listesNewsletter?: NewsletterListChoice | null;
  blocks: CmsBlock[];
};

// Textes de la liste /dispositifs (type unique) : les cartes viennent des dispositifs publiés.
export type CmsDispositifsPage = {
  title: string;
  subtitle: string;
  quizTitle: string;
  quizText: string;
  quizCtaLabel: string;
  seoTitle: string | null;
  seoDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
};

// Navigation principale du header (type unique `navigation` du CMS). Une entrée est un lien (`type` + cible) ou déplie un
// sous-menu (`children`, sans cible propre). La cible d'une relation est absente quand elle n'est pas publiée.
type CmsNavTarget = { slug: string; documentId?: string } | null;
export type CmsNavLink = {
  label: string;
  type?: "page" | "article" | "dispositif" | "url" | null;
  page?: CmsNavTarget;
  article?: CmsNavTarget;
  dispositif?: CmsNavTarget;
  url?: string | null;
  openInNewTab?: boolean | null;
  children?: CmsNavLink[] | null;
};
export type CmsNavigation = { items: CmsNavLink[] };
