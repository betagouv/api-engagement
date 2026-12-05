import { afterEach, describe, expect, it, vi } from "vitest";

describe("useQuizStore", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("fonctionne en mémoire quand window.localStorage vaut null (WebView Android)", async () => {
    vi.stubGlobal("window", { localStorage: null });
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { useQuizStore } = await import("../quiz");

    expect(() => useQuizStore.getState().reset("/sport")).not.toThrow();
    expect(useQuizStore.getState().backTo).toBe("/sport");
  });
});
