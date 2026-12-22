import { captureException } from "@/error";

import { hasBrevoApiKey, requestBrevoApi } from "./client";
import type { ContactBody, CreateOrUpdateContactParams } from "./types";
import { redactEmail } from "./utils";

// Code renvoyé par Brevo quand on crée un contact dont l'email existe déjà.
const BREVO_DUPLICATE_CONTACT_CODE = "duplicate_parameter";

const buildContactBody = (params: CreateOrUpdateContactParams): ContactBody => ({
  email: params.email,
  updateEnabled: true,
  listIds: params.listIds,
  attributes: {
    DISTINCT_ID: params.distinctId,
    MISSION_ALERT_ENABLED: params.missionAlertEnabled,
    USER_SCORING_ID: params.userScoringId,
  },
});

// SIGNUP_SOURCE et QUIZ_SESSION_ID décrivent la première inscription : ils ne sont posés qu'à la création du contact.
const buildCreateContactBody = (params: CreateOrUpdateContactParams): ContactBody => {
  const body = buildContactBody(params);
  return {
    ...body,
    updateEnabled: false,
    attributes: { ...body.attributes, SIGNUP_SOURCE: params.signupSource, QUIZ_SESSION_ID: params.userScoringId },
  };
};

const logContactInDev = (params: CreateOrUpdateContactParams, body: ContactBody) => {
  console.log(`---- BREVO CONTACT ----`);
  console.log(`[email]: ${redactEmail()}`);
  console.log(`[distinctId]: ${params.distinctId}`);
  console.log(`[listIds]: ${JSON.stringify(body.listIds)}`);
  console.log(`[attributes]: ${JSON.stringify(body.attributes, null, 2)}`);
  console.log(`---- BREVO CONTACT ----`);
};

// On garde le code et le statut Brevo sans joindre la réponse brute, qui peut contenir l'adresse du contact.
const captureContactError = (error: unknown, status?: number) => {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  const brevoCode = typeof code === "string" && /^[a-z0-9_]+$/i.test(code) ? code : "unknown_error";
  const reportedError = error instanceof Error ? error : new Error(`Brevo contact request failed: ${brevoCode}`);
  captureException(reportedError, status === undefined ? undefined : { extra: { status } });
};

// Crée le contact avec ses attributs d'origine. S'il existe déjà, on met seulement à jour ses listes et
// ses attributs courants : un upsert Brevo écraserait SIGNUP_SOURCE avec la source de la dernière inscription.
export const createOrUpdateContact = async (
  params: CreateOrUpdateContactParams,
  signal?: AbortSignal
): Promise<{ ok: boolean; data?: unknown; status?: number }> => {
  const createBody = buildCreateContactBody(params);

  try {
    if (!hasBrevoApiKey()) {
      logContactInDev(params, createBody);
      return { ok: true, data: { dev: true } };
    }

    const createRes = await requestBrevoApi<{ code?: string }>("/contacts", createBody, "POST", signal);
    if (createRes.ok) {
      return { ok: true, data: createRes.data };
    }
    if (createRes.data?.code !== BREVO_DUPLICATE_CONTACT_CODE) {
      captureContactError(createRes.data, createRes.status);
      return { ok: false, data: createRes.data, status: createRes.status };
    }

    const { listIds, attributes } = buildContactBody(params);
    const updateRes = await requestBrevoApi<unknown>(`/contacts/${encodeURIComponent(params.email)}`, { listIds, attributes }, "PUT", signal);
    if (!updateRes.ok) {
      captureContactError(updateRes.data, updateRes.status);
      return { ok: false, data: updateRes.data, status: updateRes.status };
    }
    return { ok: true, data: updateRes.data };
  } catch (error) {
    captureContactError(error);
    return { ok: false };
  }
};
