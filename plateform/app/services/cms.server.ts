import { createHash, timingSafeEqual } from "node:crypto";

import { dropIncomplete } from "~/services/cms-components.server";
import type { CmsArticle, CmsMedia, CmsPage } from "~/types/cms";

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
// Clé : le slug d'une page, `blog/article/<slug>` pour un article.
const cache = new Map<string, { page: CmsPage | CmsArticle; at: number }>();

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;
const SLUG_MAX_LENGTH = 80;
// Un article n'a qu'un segment : /blog/article/<slug>.
const ARTICLE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Strapi 5 ne peuple pas les composants imbriqués par défaut : un `populate` explicite par type de bloc.
const BLOCK_POPULATE = [
  "populate[blocks][on][blocks.hero][populate]=*",
  "populate[blocks][on][blocks.mission-detail][populate]=*",
  "populate[blocks][on][blocks.rich-text][populate]=*",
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
const ARTICLE_POPULATE = [...BLOCK_POPULATE.filter((p) => !p.includes("blocks.hero")), "populate[cover]=true", "populate[tags]=true"].join("&");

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

// Article de blog (/blog/article/<slug>), même règles que les pages.
export async function getCmsArticle(slug: string, { draft = false } = {}): Promise<CmsArticle | null> {
  if (slug.length > SLUG_MAX_LENGTH || !ARTICLE_SLUG.test(slug)) return null;
  return getCmsEntry<CmsArticle>("articles", `blog/article/${slug}`, slug, ARTICLE_POPULATE, draft);
}

async function getCmsEntry<T extends CmsPage | CmsArticle>(endpoint: "pages" | "articles", key: string, slug: string, populate: string, draft: boolean): Promise<T | null> {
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

function remember(key: string, page: CmsPage | CmsArticle) {
  // Réinsertion : l'entrée la plus ancienne est toujours en tête de la Map, et c'est elle qu'on évince au-delà de la borne.
  cache.delete(key);
  cache.set(key, { page, at: Date.now() });
  if (cache.size > CMS_CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
}

async function fetchCmsEntry<T>(endpoint: "pages" | "articles", slug: string, populate: string, status: "draft" | "published" = "published"): Promise<T | null> {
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
export type CmsArticleCard = Pick<CmsArticle, "title" | "slug" | "chapeau" | "tags" | "publicationDate"> & { cover: CmsMedia };

// Derniers articles publiés (cache de 60 s, comme les pages). Panne du CMS : liste vide, jamais une erreur (la page de l'article reste servie).
let latest: { items: CmsArticleCard[]; at: number } | null = null;
const LATEST_FETCHED = 7;

export async function getCmsLatestArticles(exceptSlug: string, limit = 6): Promise<CmsArticleCard[]> {
  if (!CMS_API_TOKEN) return [];
  if (!latest || Date.now() - latest.at >= CACHE_TTL_MS) {
    try {
      const fields = ["title", "slug", "chapeau", "publicationDate"].map((field, i) => `fields[${i}]=${field}`).join("&");
      const query = `status=published&sort=publicationDate:desc&pagination[pageSize]=${LATEST_FETCHED}&populate[cover]=true&populate[tags]=true&${fields}`;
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

// Articles indexables pour le sitemap (/blog/article/<slug>, dernière modification). Panne du CMS : aucun article, jamais une erreur.
export async function getCmsArticleUrls(): Promise<{ path: string; lastmod: string }[]> {
  if (!CMS_API_TOKEN) return [];
  try {
    const urls: { path: string; lastmod: string }[] = [];
    // Strapi plafonne pageSize à 100 : on parcourt les pages.
    for (let page = 1; ; page++) {
      const query = `status=published&filters[noindex][$ne]=true&fields[0]=slug&fields[1]=updatedAt&pagination[page]=${page}&pagination[pageSize]=100`;
      const response = await fetch(`${CMS_URL}/api/articles?${query}`, { headers: { Authorization: `Bearer ${CMS_API_TOKEN}` }, signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`CMS indisponible (${response.status})`);
      const { data, meta } = (await response.json()) as { data: { slug: string; updatedAt: string }[]; meta: { pagination: { pageCount: number } } };
      urls.push(...data.map((article) => ({ path: `/blog/article/${article.slug}`, lastmod: article.updatedAt.slice(0, 10) })));
      if (page >= meta.pagination.pageCount) return urls;
    }
  } catch {
    return [];
  }
}

// Les médias sont servis par le CMS : on rend leurs URLs absolues (seuls les `/uploads/` sont concernés).
const absolutizeMedia = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value), (key, v) => (key === "url" && typeof v === "string" && v.startsWith("/uploads/") ? `${CMS_PUBLIC_URL}${v}` : v));
