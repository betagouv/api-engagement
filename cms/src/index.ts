import type { Core } from "@strapi/strapi";
import { registerArticleValidation } from "./api/article/register";
import { registerNavigationValidation } from "./api/navigation/register";
import { registerPageHistory } from "./history";
import { registerSlugRedirects } from "./slug-redirects";

// Types de plugins à masquer du menu « Content Manager » (users gérés par les settings admin, verrous d'édition internes).
const HIDDEN_CONTENT_TYPES = ["plugin::users-permissions.user", "plugin::record-locking.open-entity"];

const ARTICLE_UID = "api::article.article";

// Rend le champ « À la une » visible : colonne de la liste des articles et rangée juste sous le titre dans l'édition. La disposition de
// l'admin est stockée en base (pas dans les schémas) : appliquée une seule fois, pour ne pas écraser une personnalisation ultérieure.
const showFeaturedField = async (strapi: Core.Strapi) => {
  const store = strapi.store({ type: "core", name: "article-featured-layout" });
  if (await store.get({ key: "applied" })) {
    return;
  }
  const contentTypes = strapi.plugin("content-manager").service("content-types");
  const contentType = strapi.contentType(ARTICLE_UID);
  const { uid: _uid, ...configuration } = await contentTypes.findConfiguration(contentType);
  type Row = { name: string; size: number }[];
  // On ne retire que `featured` de sa rangée (qui peut contenir d'autres champs, ex. le chapeau) ; les rangées vidées sont supprimées.
  const edit: Row[] = (configuration.layouts.edit as Row[]).map((row) => row.filter((field) => field.name !== "featured")).filter((row) => row.length > 0);
  const titleRow = edit.findIndex((row) => row.some((field) => field.name === "title"));
  edit.splice(titleRow + 1, 0, [{ name: "featured", size: 12 }]);
  const list = ["title", "featured", "publicationDate", "tags", "updatedAt"];
  await contentTypes.updateConfiguration(contentType, { ...configuration, layouts: { list, edit } });
  await store.set({ key: "applied", value: true });
};

export default {
  register({ strapi }: { strapi: Core.Strapi }) {
    registerPageHistory(strapi);
    registerNavigationValidation(strapi);
    registerArticleValidation(strapi);
    strapi.customFields.register({ name: "pictogram", type: "string" });
    for (const uid of HIDDEN_CONTENT_TYPES) {
      const contentType = strapi.contentType(uid as never) as { pluginOptions?: Record<string, unknown> } | undefined;
      if (contentType) {
        contentType.pluginOptions = { ...contentType.pluginOptions, "content-manager": { visible: false } };
      }
    }
    registerSlugRedirects(strapi);
  },
  // Titre des entrées « Partenaire » dans l'admin (la config en base prime sur le schéma).
  async bootstrap({ strapi }: { strapi: Core.Strapi }) {
    const components = strapi.plugin("content-manager").service("components");
    const component = components.findComponent("items.partner");
    const { settings, metadatas, layouts } = await components.findConfiguration(component);
    if (settings.mainField !== "partner") {
      await components.updateConfiguration(component, { settings: { ...settings, mainField: "partner" }, metadatas, layouts });
    }

    // Colonnes de la liste des pages : « collection » à la place de « seoTitle ».
    const contentTypes = strapi.plugin("content-manager").service("content-types");
    const page = contentTypes.findContentType("api::page.page");
    const config = await contentTypes.findConfiguration(page);
    const columns: string[] = config.layouts.list;
    if (columns.includes("seoTitle") || !columns.includes("collection")) {
      const list = columns.filter((column) => column !== "seoTitle" && column !== "collection");
      list.splice(list.indexOf("title") + 1, 0, "collection");
      const metadatas = { ...config.metadatas, collection: { ...config.metadatas.collection, list: { ...config.metadatas.collection.list, label: "Collection" } } };
      await contentTypes.updateConfiguration(page, { settings: config.settings, metadatas, layouts: { ...config.layouts, list } });
    }

    try {
      await showFeaturedField(strapi);
    } catch (error) {
      // Confort d'admin : ne doit jamais empêcher Strapi de démarrer.
      strapi.log.warn(`[article-featured-layout] ${error instanceof Error ? error.message : error}`);
    }
  },
};
