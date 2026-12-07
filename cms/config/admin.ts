import type { Core } from "@strapi/strapi";

// Preview (bouton « Ouvrir l'aperçu » de l'éditeur) : plateform rend le brouillon sur sa vraie URL, protégée par un secret partagé.
const previewConfig = (env: Core.Config.Shared.ConfigParams["env"]): Core.Config.Admin["preview"] => {
  const secret = env("CMS_PREVIEW_SECRET");
  const baseUrl = env("PLATEFORM_URL", "http://localhost:3005");
  return {
    enabled: Boolean(secret),
    config: {
      allowedOrigins: [baseUrl],
      // plateform rend toujours le brouillon : on prend donc le slug du brouillon, quel que soit l'onglet (publié ou non) d'où l'aperçu est ouvert.
      async handler(uid, { documentId }) {
        // La page Dispositifs (type unique, sans slug) est la liste /dispositifs.
        if (uid === "api::dispositifs-page.dispositifs-page") {
          return `${baseUrl}/dispositifs?preview=${encodeURIComponent(secret!)}`;
        }
        // Un article vit sous /blog/article/, un dispositif sous /dispositifs/, une page à la racine.
        const prefixes: Record<string, string> = { "api::article.article": "blog/article/", "api::dispositif.dispositif": "dispositifs/", "api::page.page": "" };
        const prefix = prefixes[uid] ?? null;
        if (prefix === null) {
          return null;
        }
        const doc = await strapi.documents(uid as "api::page.page").findOne({ documentId, status: "draft", fields: ["slug"] });
        if (!doc?.slug) {
          return null;
        }
        return `${baseUrl}/${prefix}${doc.slug}?preview=${encodeURIComponent(secret!)}`;
      },
    },
  };
};

export default ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Admin => ({
  auth: { secret: env("ADMIN_JWT_SECRET")! },
  apiToken: { salt: env("API_TOKEN_SALT")! },
  transfer: { token: { salt: env("TRANSFER_TOKEN_SALT")! } },
  secrets: { encryptionKey: env("ENCRYPTION_KEY")! },
  preview: previewConfig(env),
  flags: {
    nps: env.bool("FLAG_NPS", false),
    promoteEE: env.bool("FLAG_PROMOTE_EE", false),
  },
});
