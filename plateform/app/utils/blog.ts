// Date en toutes lettres (« 30 novembre 2026 »), fuseau fixé : le rendu serveur et celui du navigateur doivent être identiques.
export const formatArticleDate = (value: string): string =>
  new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export const articlePath = (slug: string): string => `/actualites/${slug}`;

// Textes de la page liste /actualites (en dur : pas administrables pour l'instant).
export const BLOG = {
  title: "L'actualité de l'engagement",
  subtitle: "Toute l'actualité de l'engagement en France",
  seoTitle: "L'actualité de l'engagement | TrouveTaMission.gouv.fr",
  seoDescription: "Articles et témoignages : toute l'actualité de celles et ceux qui font vivre l'engagement en France.",
};

// Ouvrir ou fermer la modale vidéo (`?video=<slug>`) ne change pas la page : pas de rechargement des données du loader.
export const skipVideoParamRevalidation = ({ currentUrl, nextUrl, defaultShouldRevalidate }: { currentUrl: URL; nextUrl: URL; defaultShouldRevalidate: boolean }): boolean => {
  const withoutVideo = (url: URL) => {
    const copy = new URL(url);
    copy.searchParams.delete("video");
    return copy.href;
  };
  return withoutVideo(currentUrl) === withoutVideo(nextUrl) ? false : defaultShouldRevalidate;
};
