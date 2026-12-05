import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));

vi.mock("@sentry/react", () => sentry);
vi.mock("~/services/config", () => ({ ENV: "production", SENTRY_DSN: "https://dsn" }));

describe("Sentry en preview du CMS", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubGlobal("document", { readyState: "complete" });
  });

  it("n'est pas initialisé quand l'URL porte le secret de preview", async () => {
    vi.stubGlobal("window", { location: { search: "?preview=secret" } });
    const { initSentry, captureException } = await import("../sentry");
    initSentry();
    captureException(new Error("boom"));
    await vi.dynamicImportSettled();

    expect(sentry.init).not.toHaveBeenCalled();
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("reste actif hors preview et envoie les erreurs survenues avant le chargement du SDK", async () => {
    vi.stubGlobal("window", { location: { search: "" } });
    const { initSentry, captureException } = await import("../sentry");
    initSentry();
    captureException(new Error("boom"));
    await vi.dynamicImportSettled();

    expect(sentry.init).toHaveBeenCalled();
    expect(sentry.captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: "boom" }),
      expect.objectContaining({ tags: { runtime: "client", service: "plateform" } }),
    );
  });
});
