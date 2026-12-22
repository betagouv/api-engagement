import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchMock = vi.fn();

const published = (slug: string) => ({ ok: true, json: async () => ({ data: [{ slug, blocks: [] }] }) });
const absent = { ok: true, json: async () => ({ data: [] }) };

// Le jeton est lu à l'import du module : on le recharge avec l'environnement voulu.
async function load() {
  vi.resetModules();
  vi.stubEnv("CMS_API_TOKEN", "jeton");
  vi.stubGlobal("fetch", fetchMock);
  return import("../cms.server");
}

describe("getCmsPage", () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("ne sollicite pas le CMS pour un slug mal formé", async () => {
    const { getCmsPage } = await load();
    for (const slug of ["../etc", "A B", "a//b", "a/", "/a", "a/../b", "-a", "a".repeat(81)]) {
      expect(await getCmsPage(slug)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("garde une page publiée en cache", async () => {
    const { getCmsPage } = await load();
    fetchMock.mockResolvedValue(published("a"));
    await getCmsPage("a");
    await getCmsPage("a");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ne met pas en cache une page absente", async () => {
    const { getCmsPage } = await load();
    fetchMock.mockResolvedValue(absent);
    expect(await getCmsPage("inconnue")).toBeNull();
    await getCmsPage("inconnue");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("borne la taille du cache en évinçant la page la plus ancienne", async () => {
    const { getCmsPage, CMS_CACHE_MAX_ENTRIES } = await load();
    fetchMock.mockImplementation(async (url: string) => published(/filters\[slug\]\[\$eq\]=([^&]+)/.exec(url)![1]));
    for (let i = 0; i <= CMS_CACHE_MAX_ENTRIES; i++) await getCmsPage(`page-${i}`);
    expect(fetchMock).toHaveBeenCalledTimes(CMS_CACHE_MAX_ENTRIES + 1);

    await getCmsPage(`page-${CMS_CACHE_MAX_ENTRIES}`); // la plus récente : en cache
    expect(fetchMock).toHaveBeenCalledTimes(CMS_CACHE_MAX_ENTRIES + 1);
    await getCmsPage("page-0"); // la plus ancienne : évincée, relue
    expect(fetchMock).toHaveBeenCalledTimes(CMS_CACHE_MAX_ENTRIES + 2);
  });

  it("ressert la dernière version connue quand le CMS tombe après l'expiration du cache", async () => {
    vi.useFakeTimers();
    const { getCmsPage } = await load();
    fetchMock.mockResolvedValueOnce(published("a"));
    const first = await getCmsPage("a");

    vi.advanceTimersByTime(61_000);
    fetchMock.mockRejectedValueOnce(new Error("CMS indisponible"));
    expect(await getCmsPage("a")).toEqual(first);
  });

  it("répond null quand le CMS n'est pas configuré", async () => {
    vi.resetModules();
    vi.stubEnv("CMS_API_TOKEN", "");
    vi.stubGlobal("fetch", fetchMock);
    const { getCmsPage } = await import("../cms.server");
    expect(await getCmsPage("a")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("canonicalCmsPath", () => {
  it("retire l'ancien préfixe /pages et le slash final", async () => {
    const { canonicalCmsPath } = await load();
    expect(canonicalCmsPath("/pages/sport")).toBe("/sport");
    expect(canonicalCmsPath("/dispositif/service-civique/")).toBe("/dispositif/service-civique");
    expect(canonicalCmsPath("/sport")).toBe("/sport");
  });

  it("ne produit jamais une URL absolue (redirection ouverte)", async () => {
    const { canonicalCmsPath } = await load();
    for (const path of ["/pages//example.org", "//example.org", "//example.org/", "/pages///example.org/x", "///example.org"]) {
      expect(canonicalCmsPath(path)).toMatch(/^\/(?!\/)/);
    }
  });
});

describe("getCmsRedirect", () => {
  const table = { ok: true, json: async () => ({ data: [{ fromSlug: "ancien", toSlug: "nouveau" }] }) };

  beforeEach(() => fetchMock.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("résout un ancien slug et lit la table une seule fois (cache)", async () => {
    const { getCmsRedirect } = await load();
    fetchMock.mockResolvedValue(table);
    expect(await getCmsRedirect("ancien")).toBe("nouveau");
    expect(await getCmsRedirect("inconnu")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ne redirige pas (sans erreur) quand le CMS est indisponible", async () => {
    const { getCmsRedirect } = await load();
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect(await getCmsRedirect("ancien")).toBeNull();
  });
});

describe("articles du blog", () => {
  beforeEach(() => fetchMock.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("n'accepte qu'un slug à un seul segment", async () => {
    const { getCmsArticle } = await load();
    for (const slug of ["a/b", "../etc", "A", "-a", "a".repeat(81)]) {
      expect(await getCmsArticle(slug)).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("interroge /api/articles sans peupler le hero, et garde le cache séparé de celui des pages", async () => {
    const { getCmsArticle, getCmsPage } = await load();
    fetchMock.mockResolvedValue(published("a"));
    await getCmsArticle("a");
    await getCmsArticle("a");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/articles?");
    expect(fetchMock.mock.calls[0][0]).not.toContain("blocks.hero");
    expect(fetchMock.mock.calls[0][0]).toContain("populate[cover]=true");

    await getCmsPage("a"); // même slug, autre type : pas de collision de cache
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("/api/pages?");
  });

  it("liste les derniers articles sans l'article courant, et sans erreur quand le CMS est indisponible", async () => {
    const { getCmsLatestArticles } = await load();
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ data: ["a", "b", "c"].map((slug) => ({ slug })) }) });
    expect((await getCmsLatestArticles("b")).map((article) => article.slug)).toEqual(["a", "c"]);

    vi.resetModules();
    const fresh = await load();
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect(await fresh.getCmsLatestArticles("b")).toEqual([]);
  });
});

describe("page liste du blog", () => {
  const list = (data: unknown[], pageCount = 1) => ({ ok: true, status: 200, json: async () => ({ data, meta: { pagination: { pageCount, total: data.length } } }) });
  const article = (slug: string, updatedAt: string, tags: { name: string; slug: string }[], noindex = false) => ({ slug, updatedAt, noindex, tags });

  beforeEach(() => fetchMock.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("liste les catégories des articles publiés, sans doublon et par ordre alphabétique", async () => {
    const { getCmsBlogTags } = await load();
    const sante = { name: "Santé", slug: "sante" };
    const actus = { name: "Actualités", slug: "actualites" };
    fetchMock.mockResolvedValue(list([article("a", "2026-11-01T10:00:00.000Z", [sante, actus]), article("b", "2026-11-02T10:00:00.000Z", [sante])]));
    expect(await getCmsBlogTags()).toEqual([actus, sante]);
  });

  it("parcourt toutes les pages de l'API pour le sitemap et en exclut les articles noindex", async () => {
    const { getCmsBlogSitemapUrls } = await load();
    const actus = { name: "Actualités", slug: "actualites" };
    fetchMock
      .mockResolvedValueOnce(list([article("a", "2026-11-01T10:00:00.000Z", [actus])], 2))
      .mockResolvedValueOnce(list([article("b", "2026-11-05T10:00:00.000Z", [actus], true), article("c", "2026-11-03T10:00:00.000Z", [])], 2));
    expect(await getCmsBlogSitemapUrls()).toEqual([
      { path: "/actualites", lastmod: "2026-11-05" },
      { path: "/actualites/categorie/actualites", title: "Actualités", lastmod: "2026-11-01" },
      { path: "/actualites/a", lastmod: "2026-11-01" },
      { path: "/actualites/c", lastmod: "2026-11-03" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("filtre une page d'articles par catégorie", async () => {
    const { getCmsArticleList } = await load();
    fetchMock.mockResolvedValue(list([{ slug: "a" }], 3));
    const result = await getCmsArticleList({ tag: "sante", page: 2 });
    expect(fetchMock.mock.calls[0][0]).toContain("filters[tags][slug][$eq]=sante");
    expect(fetchMock.mock.calls[0][0]).toContain("pagination[page]=2");
    expect(fetchMock.mock.calls[0][0]).toContain("sort[0]=publicationDate:desc&sort[1]=slug:asc"); // départage stable à date égale
    expect(result).toMatchObject({ page: 2, pageCount: 3 });
  });
});

describe("dispositifs", () => {
  const list = (data: unknown[]) => ({ ok: true, status: 200, json: async () => ({ data, meta: { pagination: { pageCount: 1, total: data.length } } }) });

  beforeEach(() => fetchMock.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("interroge /api/dispositifs sans peupler le hero, avec un cache séparé de celui des articles", async () => {
    const { getCmsDispositif, getCmsArticle } = await load();
    expect(await getCmsDispositif("a/b")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(published("a"));
    await getCmsDispositif("a");
    await getCmsDispositif("a");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/dispositifs?");
    expect(fetchMock.mock.calls[0][0]).not.toContain("blocks.hero");
    expect(fetchMock.mock.calls[0][0]).toContain("populate[keyFigures]=true");

    await getCmsArticle("a"); // même slug, autre type : pas de collision de cache
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("trie la liste par ordre choisi dans le CMS et en exclut les noindex du sitemap", async () => {
    const { getCmsDispositifList, getCmsDispositifSitemapUrls } = await load();
    fetchMock.mockResolvedValue(
      list([
        { slug: "a", name: "A", updatedAt: "2026-11-01T10:00:00.000Z", noindex: false },
        { slug: "b", updatedAt: "2026-11-05T10:00:00.000Z", noindex: true },
        { slug: "c", name: "C", updatedAt: "2026-11-03T10:00:00.000Z", noindex: false },
      ]),
    );
    expect((await getCmsDispositifList()).map((dispositif) => dispositif.slug)).toEqual(["a", "b", "c"]);
    expect(fetchMock.mock.calls[0][0]).toContain("sort[0]=order:asc&sort[1]=name:asc");
    expect(await getCmsDispositifSitemapUrls()).toEqual([
      { path: "/dispositifs", lastmod: "2026-11-05" },
      { path: "/dispositifs/a", title: "A", lastmod: "2026-11-01" },
      { path: "/dispositifs/c", title: "C", lastmod: "2026-11-03" },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1); // le sitemap relit la liste en cache
  });

  it("lit les textes de la page liste publiés (en cache), le brouillon en preview, et null tant qu'ils ne sont pas publiés", async () => {
    const { getCmsDispositifsPage } = await load();
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { title: "Titre" } }) });
    expect(await getCmsDispositifsPage()).toEqual({ title: "Titre" });
    await getCmsDispositifsPage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await getCmsDispositifsPage({ draft: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("dispositifs-page?status=draft");

    const fresh = await load();
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    expect(await fresh.getCmsDispositifsPage()).toBeNull();
  });
});

describe("getCmsPageSitemapUrls", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("liste les pages publiées hors noindex, et aucune si le CMS est indisponible", async () => {
    const { getCmsPageSitemapUrls } = await load();
    fetchMock.mockReset();
    const page = (slug: string, noindex: boolean) => ({ slug, title: slug.toUpperCase(), updatedAt: "2026-11-01T10:00:00.000Z", noindex });
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: [page("a/b", false), page("c", true)], meta: { pagination: { pageCount: 1 } } }) });
    expect(await getCmsPageSitemapUrls()).toEqual([{ path: "/a/b", title: "A/B", lastmod: "2026-11-01" }]);
    expect(fetchMock.mock.calls[0][0]).toContain("/api/pages?status=published");

    const fresh = await load();
    fetchMock.mockResolvedValue({ ok: false, status: 500, json: async () => ({}) });
    expect(await fresh.getCmsPageSitemapUrls()).toEqual([]);
  });
});

describe("getCmsNavigation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("lit la navigation publiée, avec les slugs des cibles", async () => {
    const { getCmsNavigation } = await load();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ data: { items: [{ label: "A", type: "url", url: "/quiz" }] } }) });
    expect(await getCmsNavigation()).toEqual({ items: [{ label: "A", type: "url", url: "/quiz" }] });
    const url = fetchMock.mock.calls[0][0] as string;
    expect(url).toContain("navigation?status=published");
    expect(url).toContain("populate[items][populate][children][populate][dispositif][fields][0]=slug");
  });

  it("renvoie null quand la navigation n'est pas publiée ou le CMS en panne", async () => {
    const { getCmsNavigation } = await load();
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: false, status: 404, json: async () => ({}) });
    expect(await getCmsNavigation()).toBeNull();
    const second = await load();
    fetchMock.mockRejectedValue(new Error("panne"));
    expect(await second.getCmsNavigation()).toBeNull();
  });
});

describe("articles de l'accueil", () => {
  const list = (slugs: string[]) => ({
    ok: true,
    status: 200,
    json: async () => ({ data: slugs.map((slug) => ({ slug })), meta: { pagination: { pageCount: 1, total: slugs.length } } }),
  });

  beforeEach(() => fetchMock.mockReset());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("affiche les articles « à la une », du plus récent au plus ancien, sans compléter avec les autres", async () => {
    const { getCmsHomeArticles } = await load();
    fetchMock.mockResolvedValueOnce(list(["a", "b"]));
    expect((await getCmsHomeArticles()).map((article) => article.slug)).toEqual(["a", "b"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("filters[featured][$eq]=true");
    expect(fetchMock.mock.calls[0][0]).toContain("sort=publicationDate:desc");
    expect(fetchMock.mock.calls[0][0]).toContain("pagination[pageSize]=3");
  });

  it("se rabat sur les derniers articles publiés quand aucun n'est à la une", async () => {
    const { getCmsHomeArticles } = await load();
    fetchMock.mockResolvedValueOnce(list([])).mockResolvedValueOnce(list(["x", "y", "z"]));
    expect((await getCmsHomeArticles()).map((article) => article.slug)).toEqual(["x", "y", "z"]);
    expect(fetchMock.mock.calls[1][0]).not.toContain("featured");
  });

  it("renvoie une liste vide après une seule requête quand le CMS est indisponible", async () => {
    const { getCmsHomeArticles } = await load();
    fetchMock.mockRejectedValueOnce(new Error("down"));
    expect(await getCmsHomeArticles()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("n'attend pas un CMS qui ne répond pas au-delà de son budget", async () => {
    vi.useFakeTimers();
    const { getCmsHomeArticles, HOME_BUDGET_MS } = await load();
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    const result = getCmsHomeArticles();
    await vi.advanceTimersByTimeAsync(HOME_BUDGET_MS);
    expect(await result).toEqual([]);
    vi.useRealTimers();
  });
});
