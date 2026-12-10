type FunctionEvent = {
  httpMethod: string;
  headers?: Record<string, string | undefined>;
};

const destinationVariables = new Map([
  ["www.snu.gouv.fr", "REDIRECT_URL_WWW"],
  ["moncompte.snu.gouv.fr", "REDIRECT_URL_MONCOMPTE"],
  ["admin.snu.gouv.fr", "REDIRECT_URL_ADMIN"],
]);

export const handle = async (event: FunctionEvent) => {
  const host = Object.entries(event.headers ?? {}).find(([name]) => name.toLowerCase() === "host")?.[1];
  const destinationVariable = destinationVariables.get(host?.toLowerCase().replace(/:443$/, "") ?? "");
  const headers = { "Cache-Control": "no-store" };

  if (!destinationVariable) {
    return { statusCode: 404, headers, body: "" };
  }

  if (event.httpMethod !== "GET" && event.httpMethod !== "HEAD") {
    return { statusCode: 405, headers: { ...headers, Allow: "GET, HEAD" }, body: "" };
  }

  const destination = URL.parse(process.env[destinationVariable] ?? "");
  if (!destination || destination.protocol !== "https:" || destination.username || destination.password) {
    console.error(`[snu-redirect] Destination HTTPS absente ou invalide : ${destinationVariable}`);
    return { statusCode: 500, headers, body: "" };
  }

  return { statusCode: 302, headers: { ...headers, Location: destination.href }, body: "" };
};
