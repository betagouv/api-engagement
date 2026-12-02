import type { Core } from "@strapi/strapi";
import { errors } from "@strapi/utils";

const ARTICLE_UID = "api::article.article";

// RGAA 1.1 : la cover est une image porteuse de sens, son texte alternatif est requis pour publier (vérifié sur le brouillon publié).
export const registerArticleRules = (strapi: Core.Strapi) => {
  strapi.documents.use(async (context, next) => {
    const documentId = (context.params as { documentId?: string }).documentId;
    if (context.uid === ARTICLE_UID && context.action === "publish" && documentId) {
      const draft = (await strapi.documents(ARTICLE_UID).findOne({ documentId, status: "draft", populate: ["cover"] })) as {
        cover?: { alternativeText?: string | null } | null;
      } | null;
      if (!draft?.cover?.alternativeText?.trim()) {
        throw new errors.ApplicationError("La cover doit avoir un texte alternatif (médiathèque) pour publier l'article.");
      }
    }
    return next();
  });
};
