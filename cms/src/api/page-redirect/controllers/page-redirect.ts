import { factories } from "@strapi/strapi";

const PAGE_UID = "api::page.page";
const ARTICLE_UID = "api::article.article";

// Table complète { fromSlug, toSlug } lue par plateform : toSlug = chemin public publié du contenu (slug d'une page, `blog/article/<slug>`
// d'un article, comme fromSlug). Une redirection vers un contenu non publié est omise, l'ancienne URL reste en 404. Petite table, pas de pagination.
export default factories.createCoreController("api::page-redirect.page-redirect", ({ strapi }) => ({
  async find() {
    const redirects = await strapi.documents("api::page-redirect.page-redirect").findMany({ limit: -1 });
    const filters = { documentId: { $in: [...new Set(redirects.map((r) => r.pageDocumentId as string))] } };
    const [pages, articles] = await Promise.all([
      strapi.documents(PAGE_UID).findMany({ status: "published", filters, fields: ["slug"], limit: -1 }),
      strapi.documents(ARTICLE_UID).findMany({ status: "published", filters, fields: ["slug"], limit: -1 }),
    ]);
    const pathByDocument = new Map([
      ...pages.map((page) => [page.documentId, page.slug as string] as const),
      ...articles.map((article) => [article.documentId, `blog/article/${article.slug}`] as const),
    ]);
    return {
      data: redirects.flatMap((r) => {
        const toSlug = pathByDocument.get(r.pageDocumentId as string);
        return toSlug ? [{ fromSlug: r.fromSlug as string, toSlug }] : [];
      }),
    };
  },
}));
