import type { NewsletterListChoice, NewsletterSignupSource } from "@engagement/dto";
import MailSendSvg from "@gouvfr/dsfr/dist/artwork/pictograms/digital/mail-send.svg?url";
import { type SubmitEvent, useId, useState } from "react";

import TraceSvg from "~/assets/svg/mission-alert-trace.svg";
import { subscribeNewsletter } from "~/services/newsletter";
import { useQuizStore } from "~/stores/quiz";
import { INVALID_EMAIL_FORMAT_ERROR, isValidEmail } from "~/utils/string";

// Carte insérée parmi les premières missions d'une landing : inscrit le visiteur à la newsletter mensuelle
// (missions et actualités sur l'engagement). Contenu calibré pour tenir dans la hauteur minimale d'une carte mission (min-h-90) : côte à côte, les deux
// cartes s'alignent. Pas de quiz sur ces parcours, donc pas de réponses à rattacher (contrairement au bandeau des résultats).
// `signupSource` : listes Brevo propres à la landing (ex. réengagement Police) ; sans source, liste par défaut.
export default function MissionAlertCard({ signupSource, newsletterLists }: { signupSource?: NewsletterSignupSource; newsletterLists?: NewsletterListChoice }) {
  const distinctId = useQuizStore((s) => s.distinctId);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const emailId = useId();

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!isValidEmail(trimmedEmail)) {
      setError(INVALID_EMAIL_FORMAT_ERROR);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await subscribeNewsletter({ email: trimmedEmail, distinctId, signupSource, newsletterLists });
      setSuccess(true);
    } catch {
      setError("Une erreur est survenue. Merci de réessayer.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-border-default-grey bg-blue-france-975 relative flex h-full flex-col gap-2 overflow-hidden border p-5">
      {/* Décor illisible sur fond sombre (traits clairs, pictogramme bleu foncé) : masqué en thème sombre. */}
      <img loading="lazy" src={TraceSvg} alt="" aria-hidden="true" className="pointer-events-none absolute top-1.5 right-16 dark:hidden" />
      <img loading="lazy" src={MailSendSvg} alt="" aria-hidden="true" className="pointer-events-none absolute top-2 right-4 w-14 rotate-[-11deg] dark:hidden" />

      <h3 className="fr-text--lg text-title-grey relative mb-0! pr-16 font-bold">Recevez de nouvelles missions par e-mail</h3>
      <p className="fr-text--sm relative mb-1!">1 e-mail par mois avec de nouvelles missions et des actualités sur l'engagement.</p>

      {success ? (
        <p role="status" className="text-blue-france-sun! relative mb-0! flex items-center gap-2 font-bold!">
          <span className="fr-icon-check-line" aria-hidden="true" />
          C'est noté ! Vous recevrez chaque mois de nouvelles missions et des actualités sur l'engagement.
        </p>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="relative flex flex-col gap-2">
          <div className={`fr-input-group mb-0! ${error ? "fr-input-group--error" : ""}`}>
            <label className="fr-label" htmlFor={emailId}>
              Votre adresse e-mail
              <span className="fr-hint-text">Format attendu : nom@domaine.fr</span>
            </label>
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${emailId}-hint ${error ? `${emailId}-error` : ""}`}
              className={`fr-input ${error ? "fr-input--error" : ""}`}
            />
            {error && (
              <div className="fr-messages-group" id={`${emailId}-error`} role="alert">
                <p className="fr-message fr-message--error">{error}</p>
              </div>
            )}
          </div>
          <button type="submit" disabled={loading} className="fr-btn fr-btn--secondary w-full! justify-center!">
            {loading ? "Inscription en cours…" : "Recevoir des missions"}
          </button>
          <p id={`${emailId}-hint`} className="fr-hint-text mb-0!">
            Vous pouvez vous désinscrire en un clic depuis chaque e-mail.
          </p>
        </form>
      )}
    </div>
  );
}
