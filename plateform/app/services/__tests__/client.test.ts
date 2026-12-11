import { afterEach, describe, expect, it, vi } from "vitest";
import { client } from "../client";

describe("client", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lève invalid_response quand le load balancer renvoie du texte au lieu de JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("read tcp 10.0.0.1:443: connection reset by peer", { status: 502 })));

    await expect(client.put("/api/user-scoring/1", {})).rejects.toThrow("invalid_response");
  });
});
