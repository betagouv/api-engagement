// Envoie les pages de `seed/pages/` vers un CMS déployé (staging, production) par son API REST, sans accès à la base.
// Usage, depuis `cms/` (sans Docker ni dépendances) : `CMS_REMOTE_URL=https://… CMS_REMOTE_TOKEN=… npm run seed:remote -- [slug…] [--replace]` (ou dans `cms/.env`).
// Sans slug, toutes les pages de `seed/pages/` sont envoyées. Les collections manquantes (`seed/collections.json`) sont d'abord créées.
// Jeton : Settings → API Tokens → type « Full access », à supprimer après usage.
// Sans `--replace`, une page dont le slug existe déjà est laissée telle quelle (elle a pu être modifiée dans l'admin).
// Les images sont réutilisées si un média du même nom existe déjà dans la médiathèque.
// `--dispositifs` : les dispositifs de `seed/dispositifs/` à la place des pages (pas de collection) ; sans slug, aussi la page liste (`seed/dispositifs-page.json`).
import fs from "node:fs";
import path from "node:path";

const DISPOSITIFS = process.argv.includes("--dispositifs");
const PAGES = path.join(process.cwd(), "seed", DISPOSITIFS ? "dispositifs" : "pages");
const ENDPOINT = DISPOSITIFS ? "dispositifs" : "pages";
const IMAGES = path.join(process.cwd(), "seed", "images");
const MIME_TYPES: Record<string, string> = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml" };

const CMS_REMOTE_URL = process.env.CMS_REMOTE_URL?.replace(/\/$/, "");
const CMS_REMOTE_TOKEN = process.env.CMS_REMOTE_TOKEN;

type Upload = { upload: string; alternativeText?: string };
type SeedPage = Record<string, unknown> & { slug: string; collection?: string };

const request = async <T>(pathname: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(`${CMS_REMOTE_URL}${pathname}`, {
    ...init,
    headers: { Authorization: `Bearer ${CMS_REMOTE_TOKEN}`, ...init.headers },
  });
  if (!response.ok) {
    throw new Error(`${init.method ?? "GET"} ${pathname} : ${response.status} ${await response.text()}`);
  }
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
};

const uploadImage = async ({ upload, alternativeText = "" }: Upload): Promise<number> => {
  const filepath = path.join(IMAGES, upload);
  const name = path.basename(filepath);
  const existing = await request<Array<{ id: number }>>(`/api/upload/files?filters[name][$eq]=${encodeURIComponent(name)}`);
  if (existing.length > 0) {
    return existing[0].id;
  }

  const form = new FormData();
  const file = new Blob([fs.readFileSync(filepath)], { type: MIME_TYPES[path.extname(filepath).toLowerCase()] ?? "application/octet-stream" });
  form.append("files", file, name);
  form.append("fileInfo", JSON.stringify({ name, alternativeText }));
  const [uploaded] = await request<Array<{ id: number }>>("/api/upload", { method: "POST", body: form });
  console.log(`  Image « ${name} » envoyée.`);
  return uploaded.id;
};

// Remplace chaque `{ "upload": … }` du JSON par l'id du média envoyé, comme `seed-pages.ts`.
const resolveUploads = async (value: unknown): Promise<unknown> => {
  if (Array.isArray(value)) {
    const items = [];
    for (const item of value) {
      items.push(await resolveUploads(item));
    }
    return items;
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  if ("upload" in value) {
    return uploadImage(value as Upload);
  }

  const resolved: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    resolved[key] = await resolveUploads(child);
  }
  return resolved;
};

// Crée les collections manquantes (aucune suppression) et renvoie leur documentId par nom.
const ensureCollections = async (): Promise<Map<string, string>> => {
  const names: string[] = JSON.parse(fs.readFileSync(path.join(process.cwd(), "seed", "collections.json"), "utf8"));
  const ids = new Map<string, string>();
  for (const name of names) {
    const { data: existing } = await request<{ data: Array<{ documentId: string }> }>(`/api/collections?filters[name][$eq]=${encodeURIComponent(name)}`);
    let documentId = existing[0]?.documentId;
    if (!documentId) {
      const { data: created } = await request<{ data: { documentId: string } }>("/api/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: { name } }),
      });
      documentId = created.documentId;
      console.log(`Collection « ${name} » créée.`);
    }
    ids.set(name, documentId);
  }
  return ids;
};

const savePage = async (page: SeedPage, replace: boolean, collections: Map<string, string>) => {
  // `status=draft` remonte aussi les pages jamais publiées.
  const { data: existingPages } = await request<{ data: Array<{ documentId: string }> }>(`/api/${ENDPOINT}?status=draft&filters[slug][$eq]=${encodeURIComponent(page.slug)}`);
  if (existingPages.length > 0 && !replace) {
    console.log(`${DISPOSITIFS ? "Dispositif" : "Page"} « ${page.slug} » déjà présent(e) : ignoré(e) (relancer avec --replace pour l'écraser).`);
    return;
  }
  const collection = page.collection ? collections.get(page.collection) : undefined;
  if (page.collection && !collection) {
    throw new Error(`Collection « ${page.collection} » absente de seed/collections.json.`);
  }
  for (const existingPage of existingPages) {
    await request(`/api/${ENDPOINT}/${existingPage.documentId}`, { method: "DELETE" });
  }

  const data = { ...((await resolveUploads(page)) as SeedPage), collection };
  await request(`/api/${ENDPOINT}?status=published`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  });
  console.log(`${DISPOSITIFS ? "Dispositif" : "Page"} « ${page.slug} » ${existingPages.length > 0 ? "remplacé(e)" : "créé(e)"}.`);
};

// Page liste /dispositifs (type unique) : comme une page, laissée telle quelle si elle existe déjà, sauf avec `--replace`.
const saveDispositifsPage = async (replace: boolean) => {
  // Type unique encore jamais enregistré : l'API répond 404.
  const existing = await fetch(`${CMS_REMOTE_URL}/api/dispositifs-page?status=draft`, { headers: { Authorization: `Bearer ${CMS_REMOTE_TOKEN}` } });
  if (existing.ok && !replace) {
    console.log("Page Dispositifs déjà présente : ignorée (relancer avec --replace pour l'écraser).");
    return;
  }
  await request("/api/dispositifs-page?status=published", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data: JSON.parse(fs.readFileSync(path.join(process.cwd(), "seed", "dispositifs-page.json"), "utf8")) }),
  });
  console.log(`Page Dispositifs ${existing.ok ? "remplacée" : "créée"}.`);
};

const main = async () => {
  if (!CMS_REMOTE_URL || !CMS_REMOTE_TOKEN) {
    throw new Error("CMS_REMOTE_URL et CMS_REMOTE_TOKEN sont requis.");
  }

  const args = process.argv.slice(2);
  const replace = args.includes("--replace");
  const requestedSlugs = args.filter((arg) => !arg.startsWith("--"));
  const allSlugs = fs
    .readdirSync(PAGES)
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.basename(file, ".json"));
  const slugs = requestedSlugs.length > 0 ? requestedSlugs : allSlugs;
  console.log(`CMS : ${CMS_REMOTE_URL} — ${slugs.length} ${DISPOSITIFS ? "dispositif(s)" : "page(s)"}${replace ? ", avec --replace" : ""}.`);

  const collections = DISPOSITIFS ? new Map<string, string>() : await ensureCollections();

  for (const slug of slugs) {
    const file = path.join(PAGES, `${slug}.json`);
    if (!fs.existsSync(file)) {
      throw new Error(`Aucun contenu « ${slug} » dans seed/${ENDPOINT}/.`);
    }
    const page: SeedPage = JSON.parse(fs.readFileSync(file, "utf8"));
    await savePage(page, replace, collections);
  }
  if (DISPOSITIFS && requestedSlugs.length === 0) {
    await saveDispositifsPage(replace);
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
