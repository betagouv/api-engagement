import { describe, expect, it } from "vitest";
import type { CmsNavLink } from "~/types/cms";
import { isNavLeafActive, isNavigationVisible, resolveNavigation } from "../navigation";

const link = (extra: Partial<CmsNavLink>): CmsNavLink => ({ label: "Lien", ...extra });

describe("resolveNavigation", () => {
  it("construit l'URL de chaque type de cible", () => {
    const items = resolveNavigation({
      items: [
        link({ type: "page", page: { slug: "a/b" } }),
        link({ type: "article", article: { slug: "x" } }),
        link({ type: "dispositif", dispositif: { slug: "service-civique" } }),
        link({ type: "url", url: "/quiz", openInNewTab: true }),
      ],
    });
    expect(items.map((i) => ("href" in i ? i.href : null))).toEqual(["/a/b", "/actualites/x", "/dispositifs/service-civique", "/quiz"]);
    expect(items[3]).toMatchObject({ newTab: true });
  });

  it("écarte une cible non publiée, une URL dangereuse et une entrée sans cible", () => {
    const items = resolveNavigation({
      items: [
        link({ type: "page", page: null }),
        link({ type: "url", url: "javascript:alert(1)" }),
        link({ type: "url", url: "//evil.tld" }),
        link({ type: "url", url: "http://clair.tld" }),
        link({ label: "Sans type" }),
        link({ type: "url", url: "https://ok.tld" }),
      ],
    });
    expect(items).toEqual([{ label: "Lien", href: "https://ok.tld", newTab: false }]);
  });

  it("garde les enfants publiés d'un dépliant et supprime le dépliant sans enfant restant", () => {
    const items = resolveNavigation({
      items: [
        link({ label: "A", children: [link({ label: "A1", type: "dispositif", dispositif: null }), link({ label: "A2", type: "url", url: "/dispositifs" })] }),
        link({ label: "B", children: [link({ type: "dispositif", dispositif: null })] }),
      ],
    });
    expect(items).toEqual([{ label: "A", children: [{ label: "A2", href: "/dispositifs", newTab: false }] }]);
  });

  it("ne renvoie rien sans navigation", () => {
    expect(resolveNavigation(null)).toEqual([]);
    expect(resolveNavigation({ items: [] })).toEqual([]);
  });
});

describe("isNavigationVisible", () => {
  const items = [{ label: "A", href: "/a", newTab: false }];
  it("affiche la navigation sur les pages du site, la liste des missions et les pages du CMS", () => {
    for (const path of ["/", "/missions", "/plan-du-site", "/accessibilite", "/statistiques", "/defis-engagement", "/dispositifs/service-civique", "/quizz"]) {
      expect(isNavigationVisible(items, path)).toBe(true);
    }
  });
  it("la masque sur le quiz, les résultats et la fiche mission", () => {
    for (const path of ["/quiz", "/quiz/age", "/results/abc", "/results/abc/missions/m1", "/missions/m1"]) {
      expect(isNavigationVisible(items, path)).toBe(false);
    }
  });
  it("la masque quand la page du CMS le demande, ou quand elle est vide", () => {
    expect(isNavigationVisible(items, "/engagement-securite", true)).toBe(false);
    expect(isNavigationVisible([], "/")).toBe(false);
  });
});

describe("isNavLeafActive", () => {
  it("compare l'adresse exacte, hors paramètres", () => {
    const leaf = { label: "x", href: "/dispositifs", newTab: false };
    expect(isNavLeafActive(leaf, "/dispositifs")).toBe(true);
    expect(isNavLeafActive(leaf, "/dispositifs/service-civique")).toBe(false);
    expect(isNavLeafActive({ ...leaf, href: "/missions?a=1" }, "/missions")).toBe(true);
  });
});
