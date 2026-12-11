async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });
  // Le load balancer peut répondre une page d'erreur en texte (ex. « read tcp … » en 502) : pas une erreur de code, juste une réponse invalide.
  const json = (await res.json().catch(() => ({ ok: false, code: "invalid_response" }))) as { ok: boolean; data?: T; code?: string };
  if (!res.ok || !json.ok) throw new Error(json.code ?? `fetch error on ${method} ${path}`);
  return json.data as T;
}

export const client = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>("GET", path, undefined, signal),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) => request<T>("POST", path, body, signal),
  put: <T>(path: string, body?: unknown, signal?: AbortSignal) => request<T>("PUT", path, body, signal),
};
