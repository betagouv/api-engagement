// Seed de dev (jamais en production) : recrée les pages décrites en JSON dans `seed/pages/` et les articles de `seed/articles/` (un fichier par contenu).
// Séparé de `seed.ts` (jeton de lecture de plateform, déjà lancé sur les environnements). Idempotent : relancer remplace les pages concernées.
// Usage : `docker compose exec cms npm run seed:pages` (tout) ou `npm run seed:pages -- <slug>` (un seul contenu).
// Un article liste ses tags par nom (`"tags": ["Actualités"]`) : ils sont créés au besoin.
// Un média s'écrit `{ "upload": "chemin/image.webp", "alternativeText": "…" }`, chemin relatif à `seed/images/`.
import fs from "node:fs";
import path from "node:path";

import { compileStrapi, createStrapi, type Core } from "@strapi/strapi";
import mime from "mime-types";

const SEED = path.join(process.cwd(), "seed");
const IMAGES = path.join(process.cwd(), "seed", "images");
const PAGE_UID = "api::page.page";
const ARTICLE_UID = "api::article.article";

type Upload = { upload: string; alternativeText?: string };
type SeedPage = Record<string, unknown> & { slug: string; collection?: string; tags?: string[] };

const uploadImage = async (strapi: Core.Strapi, { upload, alternativeText = "" }: Upload): Promise<number> => {
  const filepath = path.join(IMAGES, upload);
  const name = path.basename(filepath);
  const existing = await strapi.db.query("plugin::upload.file").findOne({ where: { name } });
  // Média déjà en base mais fichier absent de public/uploads (dossier vidé, base reprise…) : on le renvoie.
  const fileOnDisk = existing && fs.existsSync(path.join(process.cwd(), "public", existing.url));
  if (existing && fileOnDisk) {
    if (alternativeText) {
      await strapi.db.query("plugin::upload.file").update({ where: { id: existing.id }, data: { alternativeText } });
    }
    return existing.id;
  }
  if (existing) {
    await strapi.db.query("plugin::upload.file").delete({ where: { id: existing.id } });
  }

  const [file] = await strapi
    .plugin("upload")
    .service("upload")
    .upload({
      data: { fileInfo: { name, alternativeText } },
      files: { filepath, originalFilename: name, mimetype: mime.lookup(filepath) || "application/octet-stream", size: fs.statSync(filepath).size },
    });
  return file.id;
};

// Remplace chaque `{ "upload": … }` du JSON par l'id du média envoyé. Séquentiel : une même image (ex. un logo)
// réutilisée dans la page n'est envoyée qu'une fois.
const resolveUploads = async (strapi: Core.Strapi, value: unknown): Promise<unknown> => {
  if (Array.isArray(value)) {
    const items = [];
    for (const item of value) {
      items.push(await resolveUploads(strapi, item));
    }
    return items;
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  if ("upload" in value) {
    return uploadImage(strapi, value as Upload);
  }

  const resolved: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    resolved[key] = await resolveUploads(strapi, child);
  }
  return resolved;
};

// Tags de l'article par nom, créés au besoin (leur slug est généré par Strapi).
const tagIds = async (strapi: Core.Strapi, names: string[]) => {
  const tags = strapi.documents("api::tag.tag");
  const ids: string[] = [];
  for (const name of names) {
    const tag =
      (await tags.findFirst({ filters: { name } })) ??
      (await tags.create({
        data: {
          name,
          slug: name
            .toLowerCase()
            .normalize("NFD")
            .replace(/\p{M}/gu, "")
            .replace(/[^a-z0-9]+/g, "-"),
        } as never,
      }));
    ids.push(tag.documentId);
  }
  return ids;
};

const saveEntry = async (strapi: Core.Strapi, uid: typeof PAGE_UID | typeof ARTICLE_UID, page: SeedPage) => {
  const collection = uid === PAGE_UID && page.collection ? await strapi.documents("api::collection.collection").findFirst({ filters: { name: page.collection } }) : null;
  if (uid === PAGE_UID && page.collection && !collection) {
    throw new Error(`Collection « ${page.collection} » absente : lancer d'abord \`npm run seed\`.`);
  }
  const documents = strapi.documents(uid as "api::page.page");
  for (const old of await documents.findMany({ filters: { slug: page.slug } })) {
    await documents.delete({ documentId: old.documentId });
  }
  const { tags, ...content } = page;
  const resolved = (await resolveUploads(strapi, content)) as SeedPage;
  const data = uid === PAGE_UID ? { ...resolved, collection: collection?.documentId } : { ...resolved, tags: await tagIds(strapi, tags ?? []) };
  // Le typage généré des zones dynamiques est trop strict pour ce seed : Strapi valide le contenu à l'exécution.
  await documents.create({ status: "published", data: data as never });
  console.log(`${uid === PAGE_UID ? "Page" : "Article"} « ${page.slug} » créé(e).`);
};

const main = async () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Le seed est réservé au développement local.");
  }

  const onlySlug = process.argv[2];
  const read = (dir: string, uid: typeof PAGE_UID | typeof ARTICLE_UID) =>
    (fs.existsSync(path.join(SEED, dir)) ? fs.readdirSync(path.join(SEED, dir)).filter((file) => file.endsWith(".json")) : []).map((file) => ({
      uid,
      page: JSON.parse(fs.readFileSync(path.join(SEED, dir, file), "utf8")) as SeedPage,
    }));
  const entries = [...read("pages", PAGE_UID), ...read("articles", ARTICLE_UID)];
  const selected = onlySlug ? entries.filter(({ page }) => page.slug === onlySlug) : entries;
  if (onlySlug && selected.length === 0) {
    throw new Error(`Aucun contenu « ${onlySlug} » dans seed/pages/ ni seed/articles/.`);
  }

  const app = await createStrapi(await compileStrapi()).load();
  app.log.level = "error";

  for (const { uid, page } of selected) {
    await saveEntry(app, uid, page);
  }

  await app.destroy();
  process.exit(0);
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
