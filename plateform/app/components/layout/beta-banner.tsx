import { useEffect, useState } from "react";
import { useRouteLoaderData } from "react-router";
import { QUIZ_FLOW_VERSION } from "~/config/quiz-flow";
import type { loader as rootLoader } from "~/root";
import { TALLY_FEEDBACK_URL } from "~/services/config";
import { trackBetaBannerClicked } from "~/services/tracking/events";
import { betaBannerDismissCookie, isBetaBannerDismissed, type BetaBannerSource } from "~/utils/beta-banner";

interface BetaBannerProps {
  // Page qui affiche le bandeau : transmise à Tally et au tracking, et fermeture mémorisée séparément.
  source: BetaBannerSource;
  // quizAttemptId, transmis à Tally pour recroiser la réponse avec les réponses du quiz dans PostHog
  // (super property quiz_attempt_id).
  session?: string;
}

export default function BetaBanner({ source, session }: BetaBannerProps) {
  // Quiz : rendu initial calculé par le loader racine depuis les cookies de la requête, identique côté serveur et client.
  // Résultats : le bandeau n'est monté qu'une fois la liste chargée côté client, l'effet ci-dessous suffit.
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const [visible, setVisible] = useState(source === "quiz" && !rootData?.betaBannerDismissed);

  // Les données du loader racine datent du premier chargement : on relit le cookie après une navigation côté client.
  useEffect(() => {
    setVisible(!isBetaBannerDismissed(document.cookie, source));
  }, [source]);

  const handleClose = () => {
    setVisible(false);
    document.cookie = betaBannerDismissCookie(source, window.location.protocol === "https:");
  };

  if (!visible) return null;

  const sessionParam = session ? `&session=${encodeURIComponent(session)}` : "";
  const href = `${TALLY_FEEDBACK_URL}?source=${source}${sessionParam}&quiz_version=${encodeURIComponent(QUIZ_FLOW_VERSION)}`;

  return (
    <div className="fr-notice fr-notice--info">
      <div className="fr-container">
        <div className="fr-notice__body">
          <p>
            <span className="fr-notice__desc">Ton avis nous aide à améliorer le site.</span>
            {/* RGAA 13.x : l'ouverture dans un nouvel onglet est annoncée dans l'intitulé du lien. */}
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              title="Donner mon avis (2 min) - nouvelle fenêtre"
              className="fr-notice__link"
              onClick={() => trackBetaBannerClicked(source)}
            >
              Donner mon avis (2 min)
            </a>
          </p>
          <button type="button" className="fr-btn--close fr-btn" title="Fermer le bandeau" onClick={handleClose}>
            Fermer le bandeau
          </button>
        </div>
      </div>
    </div>
  );
}
