import { useEffect, useState } from "react";
import { useRouteLoaderData } from "react-router";
import { QUIZ_FLOW_VERSION } from "~/config/quiz-flow";
import type { loader as rootLoader } from "~/root";
import { TALLY_FEEDBACK_URL } from "~/services/config";
import { trackBetaBannerClicked } from "~/services/tracking/events";
import { betaBannerDismissCookie, isBetaBannerDismissed } from "~/utils/beta-banner";

interface BetaBannerProps {
  // quizAttemptId, transmis à Tally pour recroiser la réponse avec les réponses du quiz dans PostHog
  // (super property quiz_attempt_id).
  session?: string;
}

export default function BetaBanner({ session }: BetaBannerProps) {
  // Rendu initial calculé par le loader racine depuis les cookies de la requête : identique côté serveur et client.
  const rootData = useRouteLoaderData<typeof rootLoader>("root");
  const [visible, setVisible] = useState(!rootData?.betaBannerDismissed);

  // Les données du loader racine datent du premier chargement : on relit le cookie après une navigation côté client.
  useEffect(() => {
    setVisible(!isBetaBannerDismissed(document.cookie));
  }, []);

  const handleClose = () => {
    setVisible(false);
    document.cookie = betaBannerDismissCookie(window.location.protocol === "https:");
  };

  if (!visible) return null;

  const href = session ? `${TALLY_FEEDBACK_URL}?source=quiz&session=${encodeURIComponent(session)}&quiz_version=${encodeURIComponent(QUIZ_FLOW_VERSION)}` : null;

  return (
    <div className="fr-notice fr-notice--info">
      <div className="fr-container">
        <div className="fr-notice__body">
          <p>
            <span className="fr-notice__desc">Ton avis nous aide à l'améliorer avant le lancement.</span>
            {/* RGAA 13.x : l'ouverture dans un nouvel onglet est annoncée dans l'intitulé du lien. */}
            {href && (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                title="Donner mon avis (2 min) - nouvelle fenêtre"
                className="fr-notice__link"
                onClick={() => trackBetaBannerClicked()}
              >
                Donner mon avis (2 min)
              </a>
            )}
          </p>
          <button type="button" className="fr-btn--close fr-btn" title="Fermer le bandeau" onClick={handleClose}>
            Fermer le bandeau
          </button>
        </div>
      </div>
    </div>
  );
}
