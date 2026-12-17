import type { Core } from "@strapi/strapi";
import { rejection } from "../../rejection";
import { validateNavigation } from "./validation";

// Un lifecycle de base de données ne verrait que des références de composants (sans `type` ni `url`) : on valide donc dans le
// Document Service, où les données sont celles saisies dans l'admin.
export const registerNavigationValidation = (strapi: Core.Strapi) => {
  strapi.documents.use(async (context, next) => {
    if (context.uid === "api::navigation.navigation" && (context.action === "create" || context.action === "update")) {
      const error = validateNavigation((context.params as { data?: { items?: Parameters<typeof validateNavigation>[0] } }).data?.items);
      if (error) {
        throw rejection(error);
      }
    }
    return next();
  });
};
