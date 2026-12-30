import { SENDINBLUE_APIKEY } from "@/config";

import type { BrevoApiResponse, BrevoHttpMethod, BrevoRequestBody } from "./types";

const BREVO_API_URL = "https://api.brevo.com/v3";

export const hasBrevoApiKey = () => Boolean(SENDINBLUE_APIKEY);

export const requestBrevoApi = async <T = any>(path: string, body: BrevoRequestBody = {}, method: BrevoHttpMethod = "POST", signal?: AbortSignal): Promise<BrevoApiResponse<T>> => {
  if (!SENDINBLUE_APIKEY) {
    return { ok: false, data: "SENDINBLUE_APIKEY is undefined" as T };
  }

  const options: RequestInit = {
    method,
    signal,
    headers: {
      "api-key": SENDINBLUE_APIKEY,
      "Content-Type": "application/json",
    },
  };

  if (Object.keys(body).length > 0) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch(`${BREVO_API_URL}${path}`, options);
  // Brevo répond 204 sans corps (ex. DELETE /contacts/:id) tout en annonçant du JSON : ne pas lire un corps vide.
  const isJson = res.status !== 204 && res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : res;

  return { ok: res.ok, status: res.status, data: data as T };
};

export const api = requestBrevoApi;
