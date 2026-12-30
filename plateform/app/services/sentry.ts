import { isRouteErrorResponse, type ClientOnErrorFunction } from "react-router";
import { ENV, SENTRY_DSN } from "~/services/config";
import { isCmsPreviewLocation } from "~/utils/cms-preview";

// Désactivé en preview du CMS : les évènements embarquent l'URL complète, donc le secret.
const isSentryEnabled = ENV !== "development" && Boolean(SENTRY_DSN) && !isCmsPreviewLocation();

let isSentryInitialized = false;

// Le SDK (~30 Ko gzip) est chargé après l'évènement `load` pour ne pas retarder le premier affichage.
// Les erreurs survenues avant son arrivée sont mises en file et envoyées dès qu'il est prêt.
let sentry: typeof import("@sentry/react") | null = null;
const pendingCaptures: ((sentry: typeof import("@sentry/react")) => void)[] = [];

const isAbortError = (error: unknown) => {
  return error instanceof Error && (error.name === "AbortError" || error.message.includes("signal is aborted"));
};

// Coupure réseau côté navigateur (Chrome / Safari / Firefox) : non actionnable, l'utilisateur voit déjà un message d'erreur.
const NETWORK_ERROR_MESSAGES = ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."];

const isNetworkError = (error: unknown) => {
  return error instanceof TypeError && NETWORK_ERROR_MESSAGES.some((message) => error.message.startsWith(message));
};

const normalizeError = (error: unknown): Error => {
  if (error instanceof Error) return error;
  if (typeof error === "string") return new Error(error);

  try {
    return new Error(JSON.stringify(error));
  } catch {
    return new Error("Unknown error");
  }
};

const loadSentry = async () => {
  const Sentry = await import("@sentry/react");
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: ENV,
    sendDefaultPii: false,
    initialScope: { tags: { runtime: "client", service: "plateform" } },
    tracesSampleRate: ENV === "production" ? 0.1 : 1,
    // Erreurs injectées par les navigateurs intégrés des applis (Facebook, Instagram, WeChat…) et des extensions : pas notre code.
    // Scanner de liens d'Outlook (Safe Links) : rejet de promesse sans Error, pas notre code.
    // Navigateur resté sur la version d'avant un déploiement : modules, manifeste ou réponse de données qui ne correspondent plus.
    ignoreErrors: [
      "WebViewJavascriptBridge is not defined",
      "Java object is gone",
      "xbrowser is not defined",
      "swbrowser is not defined",
      "Object Not Found Matching Id",
      "Importing a module script failed",
      "Unable to discover routes due to manifest version mismatch",
      "Unable to decode turbo-stream response",
    ],
    // Scripts tiers : tracking API Engagement servi par app/ (sessionStorage interdit quand le navigateur bloque le stockage)
    // et chat Crisp (localStorage null en WebView, script tronqué sur réseau mobile).
    denyUrls: [/\/jstag\.js/, /client\.crisp\.chat/],
    beforeSend(event, hint) {
      if (isAbortError(hint.originalException) || isAbortError(hint.syntheticException)) {
        return null;
      }

      if (isNetworkError(hint.originalException)) {
        return null;
      }

      event.tags = { ...event.tags, runtime: "client", service: "plateform" };
      return event;
    },
  });
  sentry = Sentry;
  for (const capture of pendingCaptures.splice(0)) capture(Sentry);
};

export const initSentry = () => {
  if (!isSentryEnabled || isSentryInitialized || !SENTRY_DSN) return;
  isSentryInitialized = true;

  if (document.readyState === "complete") loadSentry();
  else window.addEventListener("load", loadSentry, { once: true });
};

export const captureException = (error: unknown, extra?: Record<string, unknown>) => {
  if (ENV === "development") {
    console.error("[Sentry] Error", error);
    if (extra) console.error("[Sentry] Context", extra);
    return;
  }

  if (!isSentryEnabled) return;

  const normalizedError = normalizeError(error);
  const capture = (Sentry: typeof import("@sentry/react")) => {
    Sentry.captureException(normalizedError, { tags: { runtime: "client", service: "plateform" }, ...(extra ? { extra } : {}) });
  };

  if (sentry) capture(sentry);
  else pendingCaptures.push(capture);
};

// React Router appelle ce callback indépendamment du rendu de l'ErrorBoundary.
export const handleRouterError: ClientOnErrorFunction = (error, { pattern, errorInfo }) => {
  if (isAbortError(error) || (isRouteErrorResponse(error) && error.status === 404)) return;

  const routeError = isRouteErrorResponse(error) ? error : undefined;
  const reportedError = routeError ? new Error(`Route error ${routeError.status} ${routeError.statusText}`) : normalizeError(error);
  // Le pattern ne contient pas les valeurs des paramètres. Ne pas transmettre
  // location, params ou error.data, qui peuvent contenir des données personnelles.
  const extra = {
    pattern,
    componentStack: errorInfo?.componentStack,
    ...(routeError ? { status: routeError.status, statusText: routeError.statusText } : {}),
  };

  // captureException journalise déjà les erreurs en développement.
  if (ENV !== "development") console.error("[Sentry] Router error", reportedError, extra);
  captureException(reportedError, extra);
};
