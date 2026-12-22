import { STATIC_PAGES } from "~/config/site-pages";
import { getCmsBlogSitemapUrls, getCmsDispositifSitemapUrls, getCmsPageSitemapUrls } from "~/services/cms.server";
import { SITE_URL } from "~/utils/seo";

// Un sitemap ne liste que des pages indexables : les pages fixes (cf. config/site-pages) et les contenus du CMS hors noindex
// (pages, articles, catégories, dispositifs). Décocher « noindex » dans le CMS suffit à y faire apparaître un contenu.
// Exclus : toute page noindex, les fiches mission (/missions/:id, sujet SEO à part) et les URL avec filtres.
export async function loader() {
  const [pageUrls, blogUrls, dispositifUrls] = await Promise.all([getCmsPageSitemapUrls(), getCmsBlogSitemapUrls(), getCmsDispositifSitemapUrls()]);
  const staticUrls = STATIC_PAGES.filter((page) => page.sitemap !== false).map(({ path, sitemap, lastmod }) => ({ path: sitemap || path, lastmod }));
  const urls = [...staticUrls, ...pageUrls, ...blogUrls, ...dispositifUrls]
    .map(({ path, lastmod }) => `  <url>\n    <loc>${SITE_URL}${path}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}\n  </url>`)
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
