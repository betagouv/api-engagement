import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/brevo/client", () => ({ hasBrevoApiKey: () => true, requestBrevoApi: vi.fn() }));
vi.mock("@/error", () => ({ captureException: vi.fn() }));

import { requestBrevoApi } from "@/services/brevo/client";
import type { CreateOrUpdateContactParams } from "@/services/brevo/types";
import { WorkerRetryableError } from "@/worker/errors";
import { handleBrevoContactSync } from "@/worker/handlers/brevo-contact-sync";

const request = vi.mocked(requestBrevoApi);
const payload: CreateOrUpdateContactParams = {
  email: "alice@example.org",
  userScoringId: "e987f227-f721-49d5-960c-67846c91c40a",
  missionAlertEnabled: false,
  listIds: [22, 23, 26],
  signupSource: "quiz",
};

describe("handleBrevoContactSync", () => {
  beforeEach(() => {
    request.mockReset();
  });

  it("met à jour un contact existant sans réécrire ses attributs de première inscription", async () => {
    request.mockResolvedValueOnce({ ok: false, status: 400, data: { code: "duplicate_parameter" } }).mockResolvedValueOnce({ ok: true, status: 204, data: {} });

    await handleBrevoContactSync(payload);

    expect(request).toHaveBeenNthCalledWith(
      1,
      "/contacts",
      expect.objectContaining({
        updateEnabled: false,
        attributes: expect.objectContaining({ SIGNUP_SOURCE: "quiz", QUIZ_SESSION_ID: payload.userScoringId }),
      }),
      "POST",
      expect.any(AbortSignal)
    );
    expect(request).toHaveBeenNthCalledWith(
      2,
      "/contacts/alice%40example.org",
      { listIds: [22, 23, 26], attributes: { MISSION_ALERT_ENABLED: false, USER_SCORING_ID: payload.userScoringId } },
      "PUT",
      expect.any(AbortSignal)
    );
  });

  it.each([429, 503])("demande un retry si Brevo répond %s", async (status) => {
    request.mockResolvedValueOnce({ ok: false, status, data: {} });

    await expect(handleBrevoContactSync(payload)).rejects.toThrow(WorkerRetryableError);
  });

  it("demande un retry si la mise à jour du doublon échoue sans réponse HTTP", async () => {
    request.mockResolvedValueOnce({ ok: false, status: 400, data: { code: "duplicate_parameter" } }).mockRejectedValueOnce(new Error("network error"));

    await expect(handleBrevoContactSync(payload)).rejects.toThrow(WorkerRetryableError);
  });

  it("ne retente pas un rejet de validation", async () => {
    request.mockResolvedValueOnce({ ok: false, status: 400, data: { code: "invalid_parameter" } });

    await expect(handleBrevoContactSync(payload)).resolves.toBeUndefined();
  });
});
