import { beforeEach, describe, expect, it, vi } from "vitest";

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  register: vi.fn(),
  unregister: vi.fn(),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
}));

vi.mock("posthog-js", () => ({ default: posthog }));
vi.mock("~/services/config", () => ({ POSTHOG_KEY: "phc_test", POSTHOG_HOST: "https://eu.example.test" }));

import { createPosthogProvider } from "../providers/posthog";

describe("provider PostHog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("document", { readyState: "complete" });
  });

  it("initialise le mode on_reject avec les collectes automatiques désactivées", async () => {
    createPosthogProvider().init?.();
    await vi.dynamicImportSettled();

    expect(posthog.init).toHaveBeenCalledWith(
      "phc_test",
      expect.objectContaining({
        api_host: "https://eu.example.test",
        defaults: "2026-05-30",
        cookieless_mode: "on_reject",
        person_profiles: "identified_only",
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_performance: false,
      }),
    );
  });

  it("capture en cookieless pendant l'attente et après refus", async () => {
    const provider = createPosthogProvider();
    provider.init?.();
    provider.setConsentStatus?.("pending");
    provider.track("page.viewed", { page_name: "homepage" });
    provider.identify?.("forbidden-id");
    await vi.dynamicImportSettled();

    expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
    expect(posthog.capture).toHaveBeenCalledWith("page.viewed", { page_name: "homepage" });
    expect(posthog.identify).not.toHaveBeenCalled();

    provider.setConsentStatus?.("denied");
    provider.track("quiz.started", { mission_id: "mission-id" });
    provider.identify?.("forbidden-id");

    expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(2);
    expect(posthog.capture).toHaveBeenLastCalledWith("quiz.started", { mission_id: "mission-id" });
    expect(posthog.identify).not.toHaveBeenCalled();
  });

  it("active la persistance et l'identification après acceptation", async () => {
    const provider = createPosthogProvider();
    provider.init?.();
    provider.setConsentStatus?.("granted");
    provider.identify?.("quiz-distinct-id", { source: "quiz" });
    await vi.dynamicImportSettled();

    expect(posthog.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
    expect(posthog.identify).toHaveBeenCalledWith("quiz-distinct-id", { source: "quiz" });
  });

  it("attend l'évènement load puis rejoue les appels dans l'ordre", async () => {
    const listeners: Record<string, () => void> = {};
    vi.stubGlobal("document", { readyState: "loading" });
    vi.stubGlobal("window", { addEventListener: (event: string, listener: () => void) => (listeners[event] = listener) });

    const provider = createPosthogProvider();
    provider.init?.();
    provider.setConsentStatus?.("granted");
    provider.track("page.viewed", { page_name: "homepage" });
    await vi.dynamicImportSettled();

    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();

    listeners.load();
    await vi.dynamicImportSettled();

    expect(posthog.init).toHaveBeenCalledOnce();
    expect(posthog.opt_in_capturing.mock.invocationCallOrder[0]).toBeLessThan(posthog.capture.mock.invocationCallOrder[0]);
    expect(posthog.capture).toHaveBeenCalledWith("page.viewed", { page_name: "homepage" });
  });
});
