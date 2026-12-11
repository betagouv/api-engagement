import { QUIZ_FLOW } from "~/config/quiz-flow";
import { getCmsBlogSitemapUrls, getCmsDispositifSitemapUrls } from "~/services/cms.server";

const SITE_URL = "https://trouvetamission.gouv.fr";

// Source unique des pages publiques indexables : ajouter une page ici suffit à la faire apparaître
// dans le sitemap (pas de fichier XML figé à maintenir en parallèle des routes).
// Un sitemap ne liste que des pages indexables. Exclus volontairement : steps du quiz après l'entrée, /results/*, /missions (noindex), fiches mission
// (/missions/:id, sujet SEO à part), pages légales et plan du site (noindex), et toute URL avec filtres (?domaine_engagement=…).
// Le blog (CMS) s'y ajoute : liste, catégories (première page) et articles, hors articles en noindex ; une catégorie sans article publié est absente.
// Les dispositifs (CMS) aussi : liste et pages, hors dispositifs en noindex.
// lastmod : uniquement une vraie date connue, jamais une date bidon commune à toutes les pages.
// Quiz : on liste directement le premier step du flow actif (pas /quiz, simple redirection), qui suit le flow s'il change.
const PUBLIC_PAGES: { path: string; lastmod?: string }[] = [{ path: "/" }, { path: QUIZ_FLOW[0].route, lastmod: "2026-11-26" }];

export async function loader() {
  const [blogUrls, dispositifUrls] = await Promise.all([getCmsBlogSitemapUrls(), getCmsDispositifSitemapUrls()]);
  const urls = [...PUBLIC_PAGES, ...blogUrls, ...dispositifUrls]
    .map(({ path, lastmod }) => `  <url>\n    <loc>${SITE_URL}${path}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}\n  </url>`)
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
