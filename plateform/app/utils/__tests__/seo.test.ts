import { describe, expect, it } from "vitest";
import { pageMeta } from "../seo";

describe("pageMeta", () => {
  it("déclare un canonical absolu pour une page indexable", () => {
    const meta = pageMeta({ pathname: "/" }, { title: "T" });
    expect(meta).toContainEqual({ tagName: "link", rel: "canonical", href: "https://trouvetamission.gouv.fr/" });
  });

  it("déclare le canonical choisi dans le CMS, chemin du site ou URL absolue", () => {
    const fromPath = pageMeta({ pathname: "/sport-2" }, { title: "T", canonical: "/sport" });
    expect(fromPath).toContainEqual({ tagName: "link", rel: "canonical", href: "https://trouvetamission.gouv.fr/sport" });
    expect(fromPath).toContainEqual({ property: "og:url", content: "https://trouvetamission.gouv.fr/sport" });
    const absolute = pageMeta({ pathname: "/sport-2" }, { title: "T", canonical: "https://www.service-civique.gouv.fr/" });
    expect(absolute).toContainEqual({ tagName: "link", rel: "canonical", href: "https://www.service-civique.gouv.fr/" });
  });

  it("garde l'adresse de la page quand le canonical du CMS est vide", () => {
    const meta = pageMeta({ pathname: "/sport" }, { title: "T", canonical: "" });
    expect(meta).toContainEqual({ tagName: "link", rel: "canonical", href: "https://trouvetamission.gouv.fr/sport" });
  });

  it("remplace le canonical par la consigne robots sur une page noindex", () => {
    const meta = pageMeta({ pathname: "/missions" }, { title: "T", robots: "noindex, follow" });
    expect(meta).toContainEqual({ name: "robots", content: "noindex, follow" });
    expect(meta.some((m) => "rel" in m && m.rel === "canonical")).toBe(false);
  });
});
