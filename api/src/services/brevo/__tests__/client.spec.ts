import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/config", () => ({ SENDINBLUE_APIKEY: "test-key" }));

import { requestBrevoApi } from "@/services/brevo/client";

describe("requestBrevoApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("ne lit pas de JSON sur un 204 qui annonce du JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(null, { status: 204, headers: { "content-type": "application/json" } })));

    const res = await requestBrevoApi("/contacts/42", {}, "DELETE");

    expect(res.ok).toBe(true);
    expect(res.status).toBe(204);
  });

  it("lit le JSON d'une réponse avec un corps", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ id: 42 }, { status: 201 })));

    const res = await requestBrevoApi("/contacts", { email: "alice@example.org" });

    expect(res.data).toEqual({ id: 42 });
  });
});
