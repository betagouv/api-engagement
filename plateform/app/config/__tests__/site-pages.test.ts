import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { STATIC_PAGES } from "../site-pages";

// Routes sans page à déclarer : ressources, outil interne et landing volontairement non référencée.
const EXCLUDED = ["/robots.txt", "/sitemap.xml", "/_cms/components", "/accompagnateurs"];

describe("pages fixes", () => {
  it("couvrent toutes les pages de routes.ts", () => {
    const routes = readFileSync(new URL("../../routes.ts", import.meta.url), "utf8");
    // Routes de premier niveau (indentation de 2 espaces), sans paramètre ni splat.
    const paths = [...routes.matchAll(/^ {2}route\("([^":*]+)"/gm)].map(([, path]) => `/${path}`).filter((path) => !path.startsWith("/api/"));
    expect(paths.length).toBeGreaterThan(0);
    const listed = STATIC_PAGES.map((page) => page.path);
    expect(paths.filter((path) => !listed.includes(path) && !EXCLUDED.includes(path))).toEqual([]);
  });
});
