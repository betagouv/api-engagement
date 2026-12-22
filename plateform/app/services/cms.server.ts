import { createHash, timingSafeEqual } from "node:crypto";

import { dropIncomplete } from "~/services/cms-components.server";
import type { CmsArticle, CmsDispositif, CmsDispositifsPage, CmsMedia, CmsNavigation, CmsPage, CmsTag, CmsVideo } from "~/types/cms";

// Client serveur du CMS (Strapi) : lit les landings depuis les loaders SSR. Jamais importé côté navigateur (`.server`).
// Sans CMS_API_TOKEN, le CMS est considéré comme non configuré (ex. environnement sans CMS) : les landings répondent 404.
const CMS_URL = process.env.CMS_URL || "http://localhost:1337";
// Les médias sont chargés par le navigateur : URL publique du CMS (différente de CMS_URL dans Docker).
export const CMS_PUBLIC_URL = process.env.CMS_PUBLIC_URL ?? CMS_URL;
const CMS_API_TOKEN = process.env.CMS_API_TOKEN;
// Secret de la preview (aperçu des brouillons depuis l'admin du CMS) : sans lui, la preview est désactivée.
const CMS_PREVIEW_SECRET = process.env.CMS_PREVIEW_SECRET;

export function isCmsPreview(searchParams: URLSearchParams): boolean {
  const given = searchParams.get("preview");
  if (!CMS_PREVIEW_SECRET || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(CMS_PREVIEW_SECRET).digest();
  return timingSafeEqual(a, b);
}

// Cache mémoire des pages publiées : évite un aller-retour CMS par visite et garde la page servie si le CMS est indisponible.
// Seules les pages existantes y entrent (jamais un 404) et sa taille est bornée : le slug vient de l'URL, il ne doit pas
// pouvoir faire grossir la mémoire du serveur.
const CACHE_TTL_MS = 60_000;
export const CMS_CACHE_MAX_ENTRIES = 200;
// Clé : le slug d'une page, `actualites/<slug>` pour un article, `dispositifs/<slug>` pour un dispositif.
type CmsEntry = CmsPage | CmsArticle | CmsDispositif;
const cache = new Map<string, { page: CmsEntry; at: number }>();

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const SLUG_MAX_LENGTH = 80;
// Un article ou un dispositif n'a qu'un segment : /actualites/<slug>, /dispositifs/<slug>.
const ARTICLE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Strapi 5 ne peuple pas les composants imbriqués par défaut : un `populate` explicite par type de bloc.
const BLOCK_POPULATE = [
  "populate[blocks][on][blocks.hero][populate]=*",
  "populate[blocks][on][blocks.mission-detail][populate]=*",
  "populate[blocks][on][blocks.rich-text][populate]=*",
  "populate[blocks][on][blocks.checklist][populate][items]=true",
  "populate[blocks][on][blocks.table][populate][columns]=true",
  "populate[blocks][on][blocks.table][populate][rows]=true",
  "populate[blocks][on][blocks.callout][populate]=*",
  "populate[blocks][on][blocks.cta-banner][populate]=*",
  "populate[blocks][on][blocks.quote][populate][quotes][populate]=*",
  "populate[blocks][on][blocks.image][populate]=*",
  "populate[blocks][on][blocks.missions][populate][slots]=true",
  "populate[blocks][on][blocks.etapes][populate][items]=true",
  "populate[blocks][on][blocks.benefits][populate][benefits]=true",
  "populate[blocks][on][blocks.cards][populate][cards]=true",
  "populate[blocks][on][blocks.stories][populate][stories][populate]=*",
  "populate[blocks][on][blocks.testimonials][populate][testimonials][populate]=*",
  "populate[blocks][on][blocks.faq][populate][questions]=true",
  "populate[blocks][on][blocks.accordion][populate]=*",
  "populate[blocks][on][blocks.partners][populate][partners]=true",
  "populate[blocks][on][blocks.newsletter][populate]=*",
  "populate[blocks][on][blocks.missions-browser][populate]=*",
  "populate[blocks][on][blocks.quote-wall][populate][quotes][populate]=*",
];
const POPULATE = BLOCK_POPULATE.join("&");
// Un article n'a pas de hero (son titre est l'unique h1) : populer un composant absent de sa zone dynamique ferait échouer la requête.
const BLOCK_POPULATE_WITHOUT_HERO = BLOCK_POPULATE.filter((p) => !p.includes("blocks.hero"));
// `video` : fichier et sous-titres d'une vidéo (composant `items.video`, vide pour un article).
const ARTICLE_POPULATE = [
  ...BLOCK_POPULATE_WITHOUT_HERO,
  "populate[cover]=true",
  "populate[tags]=true",
  "populate[video][populate][0]=file",
  "populate[video][populate][1]=captions",
].join("&");
// Un dispositif non plus : son hero est fait de ses propres champs.
const DISPOSITIF_POPULATE = [
  ...BLOCK_POPULATE_WITHOUT_HERO,
  "populate[cardImage]=true",
  "populate[logo]=true",
  "populate[heroImage]=true",
  "populate[heroImageMobile]=true",
  "populate[keyFigures]=true",
].join("&");

// URL unique d'une page : sans l'ancien préfixe /pages, sans slash final. Les « / » de tête sont réduits à un seul, sinon
// « //hote.tld » serait lu comme une URL absolue par le navigateur (redirection ouverte).
export function canonicalCmsPath(pathname: string): string {
  return pathname
    .replace(/^\/pages(?=\/)/, "")
    .replace(/(.)\/$/, "$1")
    .replace(/^\/+/, "/");
}

// Anciens slugs → slug courant (table complète, petite), mise en cache comme les pages. Panne du CMS : pas de redirection
// (l'ancienne URL reste en 404), jamais une erreur.
let redirects: { map: Map<string, string>; at: number } | null = null;

export async function getCmsRedirect(slug: string): Promise<string | null> {
  if (!CMS_API_TOKEN) return null;
  if (!redirects || Date.now() - redirects.at >= CACHE_TTL_MS) {
    try {
      const response = await fetch(`${CMS_URL}/api/page-redirects`, {
        headers: { Authorization: `Bearer ${CMS_API_TOKEN}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`CMS indisponible (${response.status})`);
      const { data } = (await response.json()) as { data: { fromSlug: string; toSlug: string }[] };
      redirects = { map: new Map(data.map((r) => [r.fromSlug, r.toSlug])), at: Date.now() };
    } catch {
      if (!redirects) return null;
    }
  }
  return redirects.map.get(slug) ?? null;
}

// Contenu publié, ou brouillon en preview (jamais mis en cache : l'éditeur doit voir sa dernière sauvegarde).
export async function getCmsPage(slug: string, { draft = false } = {}): Promise<CmsPage | null> {
  // Un slug mal formé ne correspond à aucune page : inutile de solliciter le CMS.
  if (slug.length > SLUG_MAX_LENGTH || !SLUG.test(slug)) return null;
  return getCmsEntry<CmsPage>("pages", slug, slug, POPULATE, draft);
}

// Article de blog (/actualites/<slug>), même règles que les pages.
export async function getCmsArticle(slug: string, { draft = false } = {}): Promise<CmsArticle | null> {
  if (slug.length > SLUG_MAX_LENGTH || !ARTICLE_SLUG.test(slug)) return null;
  return getCmsEntry<CmsArticle>("articles", `actualites/${slug}`, slug, ARTICLE_POPULATE, draft);
}

// Dispositif (/dispositifs/<slug>), même règles que les pages.
export async function getCmsDispositif(slug: string, { draft = false } = {}): Promise<CmsDispositif | null> {
  if (slug.length > SLUG_MAX_LENGTH || !ARTICLE_SLUG.test(slug)) return null;
  return getCmsEntry<CmsDispositif>("dispositifs", `dispositifs/${slug}`, slug, DISPOSITIF_POPULATE, draft);
}

type CmsEndpoint = "pages" | "articles" | "dispositifs";

async function getCmsEntry<T extends CmsEntry>(endpoint: CmsEndpoint, key: string, slug: string, populate: string, draft: boolean): Promise<T | null> {
  if (!CMS_API_TOKEN) return null;

  if (draft) {
    const entry = await fetchCmsEntry<T>(endpoint, slug, populate, "draft");
    return entry && { ...entry, blocks: dropIncomplete(entry.blocks) };
  }

  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.page as T;

  try {
    const entry = await fetchCmsEntry<T>(endpoint, slug, populate);
    // ponytail : pas de cache négatif (un 404 recontacte le CMS), au prix d'une requête de plus par slug inconnu.
    if (entry) remember(key, entry);
    return entry;
  } catch (error) {
    // CMS indisponible : on resert la dernière version connue plutôt qu'une erreur.
    if (cached) return cached.page as T;
    throw error;
  }
}

function remember(key: string, page: CmsEntry) {
  // Réinsertion : l'entrée la plus ancienne est toujours en tête de la Map, et c'est elle qu'on évince au-delà de la borne.
  cache.delete(key);
  cache.set(key, { page, at: Date.now() });
  if (cache.size > CMS_CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
}

async function fetchCmsEntry<T>(endpoint: CmsEndpoint, slug: string, populate: string, status: "draft" | "published" = "published"): Promise<T | null> {
  const query = `filters[slug][$eq]=${encodeURIComponent(slug)}&status=${status}&${populate}`;
  const response = await fetch(`${CMS_URL}/api/${endpoint}?${query}`, {
    headers: { Authorization: `Bearer ${CMS_API_TOKEN}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`CMS indisponible (${response.status})`);

  const { data } = (await response.json()) as { data: T[] };
  return data[0] ? absolutizeMedia(data[0]) : null;
}

// Aperçu d'un article pour les listes et le carrousel.
// Les listes ne contiennent que du publié : la couverture y est toujours présente.
// Une vidéo porte sa durée (affichée sur la carte) ; `kind` vide vaut « article ».
export type CmsArticleCard = Pick<CmsArticle, "title" | "slug" | "chapeau" | "tags" | "publicationDate" | "kind"> & {
  cover: CmsMedia;
  video?: Pick<CmsVideo, "durationSeconds"> | null;
};
// Champs et relations d'une carte (liste, derniers articles).
const CARD_QUERY = `${["title", "slug", "chapeau", "publicationDate", "kind"].map((field, i) => `fields[${i}]=${field}`).join("&")}&populate[cover]=true&populate[tags]=true&populate[video][fields][0]=durationSeconds`;

// Derniers articles publiés (cache de 60 s, comme les pages). Panne du CMS : liste vide, jamais une erreur (la page de l'article reste servie).
let latest: { items: CmsArticleCard[]; at: number } | null = null;
const LATEST_FETCHED = 7;

export async function getCmsLatestArticles(exceptSlug: string, limit = 6): Promise<CmsArticleCard[]> {
  if (!CMS_API_TOKEN) return [];
  if (!latest || Date.now() - latest.at >= CACHE_TTL_MS) {
    try {
      const query = `status=published&sort=publicationDate:desc&pagination[pageSize]=${LATEST_FETCHED}&${CARD_QUERY}`;
      const response = await fetch(`${CMS_URL}/api/articles?${query}`, { headers: { Authorization: `Bearer ${CMS_API_TOKEN}` }, signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`CMS indisponible (${response.status})`);
      const { data } = (await response.json()) as { data: CmsArticleCard[] };
      latest = { items: absolutizeMedia(data), at: Date.now() };
    } catch {
      if (!latest) return [];
    }
  }
  return latest.items.filter((article) => article.slug !== exceptSlug).slice(0, limit);
}

const authorized = { Authorization: `Bearer ${CMS_API_TOKEN}` };

// Fichier .vtt d'une vidéo (transcript et sous-titres), lu côté serveur. En développement dans Docker, l'URL publique du CMS n'est pas joignable
// depuis plateform : on passe par l'URL interne. Panne ou fichier absent : `null` (la page reste servie, sans transcript).
export async function getCmsVideoCaptions(captionsUrl: string): Promise<string | null> {
  const url = captionsUrl.startsWith(CMS_PUBLIC_URL) ? `${CMS_URL}${captionsUrl.slice(CMS_PUBLIC_URL.length)}` : captionsUrl;
  try {
    return await cachedRead(`captions:${captionsUrl}`, async () => {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`Sous-titres indisponibles (${response.status})`);
      return response.text();
    });
  } catch {
    return null;
  }
}

// Lecture en cache (60 s) avec repli sur la dernière valeur connue si le CMS est indisponible, bornée comme le cache des pages.
const readCache = new Map<string, { value: unknown; at: number }>();
async function cachedRead<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = readCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value as T;
  try {
    const value = await load();
    readCache.delete(key);
    readCache.set(key, { value, at: Date.now() });
    if (readCache.size > CMS_CACHE_MAX_ENTRIES) readCache.delete(readCache.keys().next().value!);
    return value;
  } catch (error) {
    if (cached) return cached.value as T;
    throw error;
  }
}

async function getJson<T>(path: string): Promise<{ status: number; body: T | null }> {
  const response = await fetch(`${CMS_URL}/api/${path}`, { headers: authorized, signal: AbortSignal.timeout(5000) });
  if (response.status === 404) return { status: 404, body: null };
  if (!response.ok) throw new Error(`CMS indisponible (${response.status})`);
  return { status: response.status, body: (await response.json()) as T };
}

export const HOME_ARTICLES = 3;
// Attente maximale du CMS par la page d'accueil : la section est facultative, elle ne doit pas retarder le reste de la page.
export const HOME_BUDGET_MS = 1500;
let lastHome: CmsArticleCard[] = [];

async function readHomeArticles(): Promise<CmsArticleCard[]> {
  try {
    const featured = await cachedRead("home-featured", async () => {
      const query = `status=published&filters[featured][$eq]=true&sort=publicationDate:desc&pagination[pageSize]=${HOME_ARTICLES}&${CARD_QUERY}`;
      const { body } = await getJson<{ data: CmsArticleCard[] }>(`articles?${query}`);
      return absolutizeMedia(body?.data ?? []);
    });
    return featured.length > 0 ? featured : await getCmsLatestArticles("", HOME_ARTICLES);
  } catch {
    // CMS indisponible : inutile de l'interroger une seconde fois.
    return lastHome;
  }
}

// Articles de l'accueil : ceux cochés « À la une » dans le CMS (les plus récents, 3 au plus), sinon les derniers articles publiés pour que
// la section ne soit jamais vide. CMS lent : on rend la dernière liste connue (vide : section omise) et la lecture se termine en arrière-plan.
export async function getCmsHomeArticles(): Promise<CmsArticleCard[]> {
  if (!CMS_API_TOKEN) return [];
  const read = readHomeArticles().then((articles) => (lastHome = articles));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const budget = new Promise<CmsArticleCard[]>((resolve) => {
    timer = setTimeout(() => resolve(lastHome), HOME_BUDGET_MS);
  });
  return Promise.race([read, budget]).finally(() => clearTimeout(timer));
}

export type CmsVideoLink = { slug: string; title: string };

// Vidéos publiées voisines de `slug` dans l'ordre de la liste (la plus récente d'abord) : « précédente » est plus récente, « suivante » plus ancienne.
// ponytail : 100 vidéos au plus (plafond de l'API) ; une pagination ou un point d'accès dédié du CMS au-delà.
export async function getCmsVideoNeighbours(slug: string): Promise<{ previous: CmsVideoLink | null; next: CmsVideoLink | null }> {
  if (!CMS_API_TOKEN) return { previous: null, next: null };
  const videos = await cachedRead("videos", async () => {
    const query = "status=published&filters[kind][$eq]=video&sort[0]=publicationDate:desc&sort[1]=slug:asc&fields[0]=title&fields[1]=slug&pagination[pageSize]=100";
    return (await getJson<{ data: CmsVideoLink[] }>(`articles?${query}`)).body?.data ?? [];
  }).catch(() => [] as CmsVideoLink[]);
  const index = videos.findIndex((video) => video.slug === slug);
  const link = (video?: CmsVideoLink) => (video ? { slug: video.slug, title: video.title } : null);
  return index === -1 ? { previous: null, next: null } : { previous: link(videos[index - 1]), next: link(videos[index + 1]) };
}

export const BLOG_PAGE_SIZE = 9;
export type CmsArticleList = { articles: CmsArticleCard[]; page: number; pageCount: number; total: number };

// Une page d'articles publiés, du plus récent au plus ancien (slug en départage : la date n'a pas d'heure, la pagination doit rester stable), éventuellement d'une seule catégorie (slug de tag).
export async function getCmsArticleList({ tag, page }: { tag?: string; page: number }): Promise<CmsArticleList> {
  if (!CMS_API_TOKEN) return { articles: [], page, pageCount: 0, total: 0 };
  const filter = tag ? `&filters[tags][slug][$eq]=${encodeURIComponent(tag)}` : "";
  return cachedRead(`list:${tag ?? ""}:${page}`, async () => {
    const query = `status=published&sort[0]=publicationDate:desc&sort[1]=slug:asc&pagination[page]=${page}&pagination[pageSize]=${BLOG_PAGE_SIZE}${filter}&${CARD_QUERY}`;
    const { body } = await getJson<{ data: CmsArticleCard[]; meta: { pagination: { pageCount: number; total: number } } }>(`articles?${query}`);
    return { articles: absolutizeMedia(body?.data ?? []), page, pageCount: body?.meta.pagination.pageCount ?? 0, total: body?.meta.pagination.total ?? 0 };
  });
}

type PublishedArticle = { slug: string; updatedAt: string; noindex: boolean; tags: CmsTag[] };

// Entrée CMS du sitemap. `title` est renseigné pour celles que le plan du site liste aussi.
export type CmsSitemapUrl = { path: string; lastmod: string; title?: string };

const day = (entry: { updatedAt: string }) => entry.updatedAt.slice(0, 10);
// Dernière modification d'un ensemble (les dates ISO se comparent comme du texte).
const latestDay = (entries: { updatedAt: string }[]) => entries.map(day).sort().at(-1)!;

// Toutes les entrées publiées d'une collection, en parcourant les pages de l'API (plafonnée à 100).
// ponytail : coût proportionnel au nombre d'entrées, amorti par le cache de 60 s ; un point d'accès dédié du CMS au-delà de quelques centaines.
async function fetchAllPublished<T>(endpoint: CmsEndpoint, query: string): Promise<T[]> {
  const entries: T[] = [];
  for (let page = 1; ; page++) {
    const { body } = await getJson<{ data: T[]; meta: { pagination: { pageCount: number } } }>(
      `${endpoint}?status=published&${query}&pagination[page]=${page}&pagination[pageSize]=100`,
    );
    entries.push(...(body?.data ?? []));
    if (page >= (body?.meta.pagination.pageCount ?? 0)) return entries;
  }
}

// Tous les articles publiés (slug, date, noindex, tags) : alimente les filtres de /actualites et le sitemap.
async function getPublishedArticles(): Promise<PublishedArticle[]> {
  return cachedRead("published", () =>
    fetchAllPublished<PublishedArticle>("articles", "fields[0]=slug&fields[1]=updatedAt&fields[2]=noindex&populate[tags][fields][0]=name&populate[tags][fields][1]=slug"),
  );
}

type PublishedPage = { title: string; slug: string; updatedAt: string; noindex: boolean };

// Pages du CMS (/<slug>) hors noindex, par titre. Panne du CMS : aucune.
export async function getCmsPageSitemapUrls(): Promise<CmsSitemapUrl[]> {
  if (!CMS_API_TOKEN) return [];
  try {
    const pages = await cachedRead("published-pages", () =>
      fetchAllPublished<PublishedPage>("pages", "sort=title:asc&fields[0]=title&fields[1]=slug&fields[2]=updatedAt&fields[3]=noindex"),
    );
    return pages.filter((page) => !page.noindex).map((page) => ({ path: `/${page.slug}`, title: page.title, lastmod: day(page) }));
  } catch {
    return [];
  }
}

// Catégories à afficher : celles d'au moins un article publié, par ordre alphabétique. Panne du CMS : aucune (la liste reste servie).
export async function getCmsBlogTags(): Promise<CmsTag[]> {
  if (!CMS_API_TOKEN) return [];
  try {
    const tags = new Map((await getPublishedArticles()).flatMap((article) => article.tags.map((tag) => [tag.slug, { name: tag.name, slug: tag.slug }] as const)));
    return [...tags.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  } catch {
    return [];
  }
}

// Pages du blog pour le sitemap : liste (dès qu'un article est publié), première page de chaque catégorie et articles hors noindex. Panne du CMS : aucune.
export async function getCmsBlogSitemapUrls(): Promise<CmsSitemapUrl[]> {
  if (!CMS_API_TOKEN) return [];
  try {
    const published = await getPublishedArticles();
    if (published.length === 0) return [];
    const articles = published.filter((article) => !article.noindex);
    const byTag = new Map<string, { name: string; list: PublishedArticle[] }>();
    for (const article of articles) for (const { slug, name } of article.tags) byTag.set(slug, { name, list: [...(byTag.get(slug)?.list ?? []), article] });
    return [
      { path: "/actualites", lastmod: latestDay(published) },
      ...[...byTag]
        .sort(([, a], [, b]) => a.name.localeCompare(b.name, "fr"))
        .map(([slug, { name, list }]) => ({ path: `/actualites/categorie/${slug}`, title: name, lastmod: latestDay(list) })),
      ...articles.map((article) => ({ path: `/actualites/${article.slug}`, lastmod: day(article) })),
    ];
  } catch {
    return [];
  }
}

// Aperçu d'un dispositif pour la liste /dispositifs et « Découvre aussi ». Les listes ne contiennent que du publié : l'image de la carte y est toujours présente.
export type CmsDispositifCard = Pick<CmsDispositif, "name" | "slug" | "cardDescription" | "cardTags" | "logo" | "updatedAt" | "noindex"> & { cardImage: CmsMedia };

// Tous les dispositifs publiés, dans l'ordre choisi dans le CMS (nom en départage). Peu nombreux : une seule page de l'API.
export async function getCmsDispositifList(): Promise<CmsDispositifCard[]> {
  if (!CMS_API_TOKEN) return [];
  return cachedRead("dispositifs", async () => {
    const fields = ["name", "slug", "cardDescription", "cardTags", "updatedAt", "noindex"].map((field, i) => `fields[${i}]=${field}`).join("&");
    const query = `status=published&sort[0]=order:asc&sort[1]=name:asc&pagination[pageSize]=100&populate[cardImage]=true&populate[logo]=true&${fields}`;
    const { body } = await getJson<{ data: CmsDispositifCard[] }>(`dispositifs?${query}`);
    return absolutizeMedia(body?.data ?? []);
  });
}

// Textes de la liste /dispositifs : publiés (cache de 60 s), ou brouillon en preview (jamais mis en cache). Absents : null.
export async function getCmsDispositifsPage({ draft = false } = {}): Promise<CmsDispositifsPage | null> {
  if (!CMS_API_TOKEN) return null;
  const load = async () => (await getJson<{ data: CmsDispositifsPage }>(`dispositifs-page?status=${draft ? "draft" : "published"}`)).body?.data ?? null;
  return draft ? load() : cachedRead("dispositifs-page", load);
}

// Cibles des relations d'une entrée de navigation : le slug construit l'URL, le documentId identifie l'entrée de façon stable (tracking).
const NAV_TARGETS = ["page", "article", "dispositif"];
const NAV_POPULATE = [
  ...NAV_TARGETS.flatMap((target) => [`populate[items][populate][${target}][fields][0]=slug`, `populate[items][populate][${target}][fields][1]=documentId`]),
  ...NAV_TARGETS.flatMap((target) => [
    `populate[items][populate][children][populate][${target}][fields][0]=slug`,
    `populate[items][populate][children][populate][${target}][fields][1]=documentId`,
  ]),
].join("&");

// Navigation du header, publiée uniquement (cache de 60 s). Non publiée, absente ou CMS indisponible sans version connue : null (aucune navigation affichée).
export async function getCmsNavigation(): Promise<CmsNavigation | null> {
  if (!CMS_API_TOKEN) return null;
  try {
    return await cachedRead("navigation", async () => (await getJson<{ data: CmsNavigation }>(`navigation?status=published&${NAV_POPULATE}`)).body?.data ?? null);
  } catch {
    return null;
  }
}

// Dispositifs pour le sitemap : liste (dès qu'un dispositif est publié) et pages hors noindex. Panne du CMS : aucune.
export async function getCmsDispositifSitemapUrls(): Promise<CmsSitemapUrl[]> {
  if (!CMS_API_TOKEN) return [];
  try {
    const dispositifs = await getCmsDispositifList();
    if (dispositifs.length === 0) return [];
    return [
      { path: "/dispositifs", lastmod: latestDay(dispositifs) },
      ...dispositifs
        .filter((dispositif) => !dispositif.noindex)
        .map((dispositif) => ({ path: `/dispositifs/${dispositif.slug}`, title: dispositif.name, lastmod: day(dispositif) })),
    ];
  } catch {
    return [];
  }
}

// Les médias sont servis par le CMS : on rend leurs URLs absolues (seuls les `/uploads/` sont concernés).
const absolutizeMedia = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value), (key, v) => (key === "url" && typeof v === "string" && v.startsWith("/uploads/") ? `${CMS_PUBLIC_URL}${v}` : v));
