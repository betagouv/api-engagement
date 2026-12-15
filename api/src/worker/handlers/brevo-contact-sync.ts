import { hasBrevoApiKey } from "@/services/brevo/client";
import { createOrUpdateContact } from "@/services/brevo/contact";
import type { CreateOrUpdateContactParams } from "@/services/brevo/types";
import { WorkerRetryableError } from "@/worker/errors";

const BREVO_CONTACT_TIMEOUT_MS = 10_000;

export const handleBrevoContactSync = async (contact: CreateOrUpdateContactParams): Promise<void> => {
  if (!hasBrevoApiKey()) {
    throw new WorkerRetryableError("Brevo contact sync: API key missing");
  }

  const result = await createOrUpdateContact(contact, AbortSignal.timeout(BREVO_CONTACT_TIMEOUT_MS));
  if (result.ok) {
    return;
  }

  if (result.status === 400 || result.status === 422) {
    console.warn("[brevo-contact-sync] Contact rejected by Brevo", { status: result.status });
    return;
  }

  throw new WorkerRetryableError(`Brevo contact sync failed: ${result.status ?? "no HTTP status"}`);
};
