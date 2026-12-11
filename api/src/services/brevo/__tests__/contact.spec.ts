import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requestBrevoApi: vi.fn(), captureException: vi.fn() }));

vi.mock("../client", () => ({ hasBrevoApiKey: () => true, requestBrevoApi: mocks.requestBrevoApi }));
vi.mock("@/error", () => ({ captureException: mocks.captureException }));

import { createOrUpdateContact } from "@/services/brevo/contact";

describe("createOrUpdateContact", () => {
  it("remonte une erreur Brevo avec un titre lisible dans Sentry", async () => {
    mocks.requestBrevoApi.mockResolvedValueOnce({ ok: false, data: { code: "internal_server_error", message: "Internal Server Error" } });

    const result = await createOrUpdateContact({ email: "alice@example.org", missionAlertEnabled: false, listIds: [23] });

    expect(result.ok).toBe(false);
    const [reportedError] = mocks.captureException.mock.calls[0];
    expect(reportedError).toBeInstanceOf(Error);
    expect(reportedError.message).toBe("Brevo contact request failed: internal_server_error");
  });
});
