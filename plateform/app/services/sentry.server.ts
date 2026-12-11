import { randomUUID } from "node:crypto";
import * as Sentry from "@sentry/node";
import { ENV, SENTRY_DSN } from "~/services/config";

const requestIds = new WeakMap<Request, string>();
// Pour chaque erreur déjà journalisée : true si elle a aussi été envoyée à Sentry.
const loggedErrors = new WeakMap<Request, Map<unknown, boolean>>();

export function getRequestId(request: Request): string {
  let id = requestIds.get(request);
  if (!id) {
    const incoming = request.headers.get("x-request-id");
    id = incoming && /^[a-zA-Z0-9_-]{1,128}$/.test(incoming) ? incoming : randomUUID();
    requestIds.set(request, id);
  }
  return id;
}

// Les messages libres peuvent contenir des corps de réponse ou des données personnelles.
// Conserver les frames techniques et les codes réseau, sans le message ni l'objet brut.
export function describeError(error: unknown, depth = 0): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: "UnknownError" };
  const code = "code" in error && typeof error.code === "string" && /^[a-zA-Z0-9_]{1,64}$/.test(error.code) ? error.code : undefined;
  const stack = error.stack
    ?.split("\n")
    .filter((line) => /^\s+at /.test(line))
    .slice(0, 12)
    .join("\n");
  return { name: error.name, code, stack, cause: depth < 3 && error.cause instanceof Error ? describeError(error.cause, depth + 1) : undefined };
}

let initialized = false;

function initServerSentry(): boolean {
  const dsn = SENTRY_DSN;
  const environment = process.env.ENV ?? ENV;
  if (!dsn || environment === "development") return false;
  if (!initialized) {
    Sentry.init({
      dsn,
      environment,
      sendDefaultPii: false,
      // Le contexte imbrique error.cause.cause : sans cela, le code réseau d'origine (ECONNRESET…) apparaît comme « [Object] ».
      normalizeDepth: 6,
      // Seules les erreurs déjà anonymisées par notre logger sont envoyées.
      defaultIntegrations: false,
      skipOpenTelemetrySetup: true,
      initialScope: { tags: { runtime: "server", service: "plateform" } },
      beforeSend(event) {
        delete event.request;
        delete event.user;
        delete event.breadcrumbs;
        event.tags = { ...event.tags, runtime: "server", service: "plateform" };
        return event;
      },
    });
    initialized = true;
  }
  return true;
}

function toReportedError(details: Record<string, unknown>, event: string, depth = 0): Error {
  const name = typeof details.name === "string" ? details.name : "Error";
  const message = `${event}: ${typeof details.code === "string" ? details.code : name}`;
  const cause = depth < 3 && details.cause && typeof details.cause === "object" ? toReportedError(details.cause as Record<string, unknown>, event, depth + 1) : undefined;
  const error = new Error(message, { cause });
  error.name = name;
  // Conserver les frames d'origine pour le regroupement et les sourcemaps,
  // sans remettre le message libre qui pouvait contenir des données privées.
  error.stack = `${name}: ${message}${typeof details.stack === "string" ? `\n${details.stack}` : ""}`;
  return error;
}

// Code de la cause la plus profonde (ex. ECONNRESET derrière « fetch failed »), pour filtrer dans Sentry.
function getRootCauseCode(details: Record<string, unknown>): string | undefined {
  const cause = details.cause as Record<string, unknown> | undefined;
  if (cause) return getRootCauseCode(cause) ?? (typeof cause.code === "string" ? cause.code : undefined);
  return undefined;
}

// report: false écrit seulement le log, sans Sentry. Utile quand l'appelant peut encore absorber l'erreur
// (fallback de loader) : si elle remonte ensuite jusqu'à React Router, elle est envoyée à Sentry à ce moment-là.
export function logServerError(request: Request, event: string, error: unknown, details: Record<string, unknown> = {}, { report = true } = {}) {
  if (request.signal.aborted) return;
  const seen = loggedErrors.get(request) ?? new Map<unknown, boolean>();
  const alreadyReported = seen.get(error);
  if (alreadyReported || (alreadyReported === false && !report)) return;
  seen.set(error, report);
  loggedErrors.set(request, seen);
  const context = {
    timestamp: new Date().toISOString(),
    level: "error",
    service: "plateform",
    runtime: "server",
    event,
    request_id: getRequestId(request),
    method: request.method,
    path: new URL(request.url).pathname,
    ...details,
  };
  const errorDetails = describeError(error);
  if (alreadyReported === undefined) console.error(JSON.stringify({ ...context, error: errorDetails }));
  if (!report) return;
  try {
    if (!initServerSentry()) return;
    Sentry.captureException(toReportedError(errorDetails, event), {
      tags: { runtime: "server", service: "plateform", event, request_id: context.request_id, root_cause: getRootCauseCode(errorDetails) },
      extra: { ...context, error: errorDetails },
    });
  } catch {
    // Un problème d'observabilité ne doit pas casser la réponse HTTP.
    console.warn(JSON.stringify({ level: "warn", service: "plateform", event: "sentry_reporting_failed", runtime: "server" }));
  }
}
