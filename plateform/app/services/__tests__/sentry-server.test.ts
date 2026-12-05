import { beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }));

vi.mock("@sentry/node", () => sentry);
vi.mock("~/services/config", () => ({ ENV: "production", SENTRY_DSN: "https://dsn" }));

describe("logServerError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("n'envoie pas à Sentry une erreur journalisée avec report: false", async () => {
    const { logServerError } = await import("../sentry.server");
    logServerError(new Request("http://localhost/sport"), "upstream_error", new Error("boom"), {}, { report: false });

    expect(console.error).toHaveBeenCalledOnce();
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it("envoie à Sentry, sans second log, une erreur absorbée puis remontée jusqu'à React Router", async () => {
    const { logServerError } = await import("../sentry.server");
    const request = new Request("http://localhost/sport");
    const error = new Error("boom");
    logServerError(request, "upstream_error", error, {}, { report: false });
    logServerError(request, "request_error", error);
    logServerError(request, "request_error", error);

    expect(console.error).toHaveBeenCalledOnce();
    expect(sentry.captureException).toHaveBeenCalledOnce();
  });

  it("tague le code réseau d'origine", async () => {
    const { logServerError } = await import("../sentry.server");
    const networkError = new TypeError("fetch failed", { cause: Object.assign(new Error("socket"), { code: "ECONNRESET" }) });
    logServerError(new Request("http://localhost/sport"), "upstream_error", new Error("upstream", { cause: networkError }));

    expect(sentry.captureException).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ tags: expect.objectContaining({ root_cause: "ECONNRESET" }) }));
  });
});
