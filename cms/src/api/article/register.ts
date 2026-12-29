import type { Core } from "@strapi/strapi";
import { rejection } from "../../rejection";
import { validateArticle } from "./validation";

const UID = "api::article.article";

// À la publication seulement (un brouillon peut être incomplet) : on relit le brouillon dans le Document Service, car les champs
// d'un composant ne sont pas visibles dans un lifecycle de base de données.
// ponytail : une création directe en `status: published` par l'API n'est pas contrôlée ; le contenu se saisit dans l'admin.
export const registerArticleValidation = (strapi: Core.Strapi) => {
  strapi.documents.use(async (context, next) => {
    if (context.uid === UID && context.action === "publish") {
      const { documentId } = context.params as { documentId: string };
      const draft = await strapi.documents(UID).findOne({ documentId, status: "draft", populate: { blocks: true, video: { populate: ["file", "captions"] } } });
      const error = draft && validateArticle(draft as Parameters<typeof validateArticle>[0]);
      if (error) {
        throw rejection(error);
      }
    }
    return next();
  });
};
