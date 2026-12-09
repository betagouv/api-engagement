import type { PostHog } from "posthog-js";

import { POSTHOG_HOST, POSTHOG_KEY } from "~/services/config";

import type { TrackingConsentStatus, TrackingProperties, TrackingProvider, TrackingTraits } from "../types";

// Provider PostHog. `init()` n'est appelé que côté navigateur (cf. garde `typeof window` dans
// `../index`), donc le SDK n'est initialisé que dans le browser. Sans clé `VITE_POSTHOG_KEY`,
// le provider reste inerte plutôt que d'échouer.
// Le SDK (~120 Ko gzip) est chargé après l'évènement `load` pour ne pas retarder le premier affichage.
// Les appels faits avant son arrivée sont mis en file et rejoués dans l'ordre.
export function createPosthogProvider(): TrackingProvider {
  let ready = false;
  let consentStatus: TrackingConsentStatus | null = null;
  let client: PostHog | null = null;
  const pendingCalls: ((client: PostHog) => void)[] = [];

  const withClient = (call: (client: PostHog) => void) => {
    if (client) call(client);
    else pendingCalls.push(call);
  };

  const loadPosthog = async (key: string) => {
    const { default: posthog } = await import("posthog-js");
    posthog.init(key, {
      api_host: POSTHOG_HOST,
      defaults: "2026-05-30",
      // Le statut PostHog reste en opt-out tant que le gestionnaire DSFR n'a pas reçu d'accord :
      // les évènements sont alors cookieless, puis deviennent persistants après acceptation.
      cookieless_mode: "on_reject",
      // Ne crée un profil personne que pour les utilisateurs identifiés (limite la collecte).
      person_profiles: "identified_only",
      autocapture: false,
      capture_pageview: false,
      capture_pageleave: false,
      capture_performance: false, // web vitals
    });
    client = posthog;
    for (const call of pendingCalls.splice(0)) call(posthog);
  };

  return {
    name: "posthog",

    init() {
      if (ready) return;
      if (!POSTHOG_KEY) {
        console.warn("[tracking] VITE_POSTHOG_KEY manquant : provider PostHog inactif");
        return;
      }
      const key = POSTHOG_KEY;
      if (document.readyState === "complete") loadPosthog(key);
      else window.addEventListener("load", () => loadPosthog(key), { once: true });
      ready = true;
    },

    setConsentStatus(status: TrackingConsentStatus) {
      if (!ready || status === consentStatus) return;
      consentStatus = status;

      if (status === "granted") {
        // `false` évite d'ajouter un évènement technique `$opt_in` au plan de tracking métier.
        withClient((client) => client.opt_in_capturing({ captureEventName: false }));
        return;
      }

      // `on_reject` utilise l'opt-out pour activer le hash serveur cookieless. Cela couvre le
      // refus explicite comme l'état pending piloté par le gestionnaire de consentement.
      withClient((client) => client.opt_out_capturing());
    },

    track(event: string, properties?: TrackingProperties) {
      if (!ready || consentStatus === null) return;
      withClient((client) => client.capture(event, properties));
    },

    identify(distinctId: string, traits?: TrackingTraits) {
      if (!ready || consentStatus !== "granted") return;
      withClient((client) => client.identify(distinctId, traits));
    },

    register(properties: TrackingProperties) {
      if (!ready) return;
      withClient((client) => client.register(properties));
    },

    unregister(property: string) {
      if (!ready) return;
      withClient((client) => client.unregister(property));
    },
  };
}
