import type { ReactNode } from "react";

// Dimensions de la maquette (tablette 900 px, desktop 1440 px) partagées par tous les heros avec visuel.
export const HERO_MIN_HEIGHT = "md:min-h-120 lg:min-h-170";
export const HERO_IMAGE_CLASS = "block h-auto w-full md:absolute md:right-0 md:bottom-0 md:w-[52%] lg:w-[56%] lg:max-w-[812px]";

// Hero partagé par les landings : texte et CTA quiz à gauche, visuel (`children`) sous le texte sur mobile.
// Le visuel se positionne lui-même à partir de la tablette (calé en bas à droite de la zone du visuel, 1440 px max, cf. `HERO_IMAGE_CLASS`) ;
// `className` porte le fond et, avec un visuel, `HERO_MIN_HEIGHT`.
export default function Hero({
  badge,
  kicker,
  title,
  titleClassName = "",
  description,
  descriptionClassName = "",
  contentClassName = "md:max-w-[378px] lg:max-w-[619px]",
  hint,
  onStartQuiz,
  ctaLabel = "Trouve ta mission",
  action,
  id,
  className = "",
  children,
}: {
  // Pastille au-dessus du titre (ex. domaine d'une landing thématique) : une chaîne reçoit la pastille par défaut,
  // un élément est rendu tel quel (ex. badge DSFR).
  badge?: ReactNode;
  kicker?: string;
  title: ReactNode;
  // Titre : 32/40 jusqu'à la tablette, 64/72 en desktop (maquette) ; classes supplémentaires éventuelles.
  titleClassName?: string;
  description: ReactNode;
  descriptionClassName?: string;
  // Largeur de la colonne de texte à partir de la tablette (par défaut : 378 px puis 619 px, à côté du visuel).
  contentClassName?: string;
  // Sans `onStartQuiz`, pas de CTA quiz (ni d'indication) sous la description.
  hint?: string;
  onStartQuiz?: () => void;
  // Libellé du CTA quiz (tutoiement par défaut ; une landing en vouvoiement passe le sien).
  ctaLabel?: string;
  // Bloc affiché sous le texte à la place du CTA quiz (ex. recherche par localisation).
  action?: ReactNode;
  // Cible d'ancre (ex. CTA en bas de page qui renvoie au hero) : rendue focusable (tabindex -1) pour que le focus la suive.
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} tabIndex={id ? -1 : undefined} className={`relative overflow-hidden rounded-b-[20px] md:rounded-none ${className}`}>
      <div className="fr-container relative z-10">
        <div className={`pt-6 md:pt-12 lg:pt-25 ${contentClassName}`}>
          {typeof badge === "string" ? (
            <p className="bg-action-low-blue-france text-blue-france-sun mb-2! w-fit rounded-full px-2.5 text-xs leading-5! font-bold uppercase">{badge}</p>
          ) : (
            badge
          )}
          {kicker && <p className="fr-h4 text-title-grey! mb-0! md:mb-2! lg:text-[32px]! lg:leading-10!">{kicker}</p>}
          <h1 className={`text-title-grey! fr-mb-2w text-[32px]! leading-10! lg:text-[64px]! lg:leading-18! ${titleClassName}`}>{title}</h1>
          <p className={`fr-text--lead mb-4! md:mb-6! ${descriptionClassName}`}>{description}</p>

          {onStartQuiz && (
            <>
              <button type="button" onClick={onStartQuiz} className="fr-btn fr-btn--lg w-full! justify-center! md:max-w-60!">
                {ctaLabel}
              </button>
              {hint && <p className="fr-text--xs text-mention-grey fr-mt-1w mb-0! text-center italic md:max-w-60! md:text-left">{hint}</p>}
            </>
          )}
        </div>
        {/* Hors de la colonne de texte : peut occuper toute la largeur du conteneur (ex. tablette). */}
        {action}
      </div>

      {/* Zone du visuel limitée à la largeur de la maquette desktop et centrée : au-delà de 1440 px, le visuel reste près du texte au lieu de coller au bord de l'écran. */}
      <div className="md:absolute md:inset-0 md:mx-auto md:max-w-[1440px]">{children}</div>
    </section>
  );
}
