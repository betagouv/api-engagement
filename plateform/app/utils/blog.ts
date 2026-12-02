// Date en toutes lettres (« 30 novembre 2026 »), fuseau fixé : le rendu serveur et celui du navigateur doivent être identiques.
export const formatArticleDate = (value: string): string =>
  new Date(value).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

export const articlePath = (slug: string): string => `/blog/article/${slug}`;
