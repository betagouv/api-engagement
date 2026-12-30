import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ requestBrevoApi: vi.fn(), captureException: vi.fn() }));

vi.mock("../client", () => ({ hasBrevoApiKey: () => true, requestBrevoApi: mocks.requestBrevoApi }));
vi.mock("@/error", () => ({ captureException: mocks.captureException }));

import { sendTemplate, TEMPLATE_IDS } from "@/services/brevo/email";

describe("sendTemplate", () => {
  it("remonte le statut HTTP quand la réponse Brevo n'a pas de code", async () => {
    mocks.requestBrevoApi.mockResolvedValueOnce({ ok: false, status: 502, data: {} });

    const result = await sendTemplate(TEMPLATE_IDS.TTM_MISSIONS_LISTING, { emailTo: ["alice@example.org"], params: {} });

    expect(result.ok).toBe(false);
    const [reportedError, context] = mocks.captureException.mock.calls[0];
    expect(reportedError.message).toBe("Brevo email request failed: unknown_error (HTTP 502)");
    expect(context.extra.status).toBe(502);
  });
});
