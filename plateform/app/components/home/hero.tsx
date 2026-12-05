import HeroBackgroundDesktop from "~/assets/images/home/hero-background-desktop.webp";
import HeroBackgroundMobile from "~/assets/images/home/hero-background-mobile.webp";
import HeroBackgroundMobileSmall from "~/assets/images/home/hero-background-mobile-780.webp";

const CHIPS = [
  { icon: "fr-icon-team-line", className: "bg-green-bourgeon-975 text-[#4b9f6c]", label: "Rencontrer des nouvelles personnes" },
  { icon: "fr-icon-briefcase-line", className: "bg-blue-france-950 text-blue-france-sun", label: "Trouver une première expérience" },
  { icon: "fr-icon-plant-line", className: "bg-blue-france-950 text-blue-france-sun", label: "Devenir bénévole" },
  { icon: "fr-icon-search-line", className: "bg-yellow-tournesol-950 text-[#dfb135]", label: "Découvrir un métier" },
  { icon: "fr-icon-heart-line", className: "bg-pink-tuile-950 text-[#fa7659]", label: "Me rendre utile" },
  { icon: "fr-icon-money-euro-circle-line", className: "bg-brown-caramel-950 text-[#d69e75]", label: "Trouver une mission indemnisée" },
];

interface HeroProps {
  onStartQuiz: () => void;
}

export default function Hero({ onStartQuiz }: HeroProps) {
  return (
    // Sous `lg`, le collage mobile se place sous le texte et remonte légèrement derrière (`z-10`) : sa marge haute
    // est transparente, elle passe sous la mention du bouton.
    // À partir de `lg`, texte et collage partagent la même cellule de grille : le collage se cale à droite
    // sous le texte et donne sa hauteur au bandeau beige.
    <section className="bg-brown-cafe-creme-975 lg:grid">
      <div className="fr-container relative z-10 pt-14! pb-8! lg:col-start-1 lg:row-start-1 lg:self-center lg:pt-16! lg:pb-0!">
        <div className="w-full lg:max-w-[48%]">
          <p className="fr-h1 text-4xl! md:text-5xl! lg:text-6xl! xl:text-7xl! text-title-grey">Et si une mission pouvait t'aider à avancer ?</p>
          <p className="fr-text--lead text-default-grey fr-mb-3w">
            TrouveTaMission.gouv.fr réunit tous les dispositifs publics d'engagement : bénévolat, Service Civique, réserves militaires, pompiers volontaires… Réponds à quelques
            questions et découvre les missions d'engagement qui te ressemblent.
          </p>

          <ul role="list" className="list-none! flex flex-wrap gap-2 p-0! fr-mb-4w">
            {CHIPS.map((chip) => (
              <li key={chip.label} className="bg-background flex items-center gap-2 rounded-full p-1 shadow-[0_4px_7px_rgba(0,0,0,0.1)]">
                <span aria-hidden="true" className={`${chip.icon} fr-icon--sm flex size-6 items-center justify-center rounded-full ${chip.className}`} />
                <span className="fr-text--xs text-default-grey fr-mb-0 pr-2">{chip.label}</span>
              </li>
            ))}
          </ul>

          <div className="w-full! lg:w-fit! flex flex-col items-center">
            <button type="button" onClick={onStartQuiz} className="fr-btn fr-btn--lg lg:px-12! justify-center! w-full! lg:w-auto!">
              Trouver ma mission
            </button>
            <p className="fr-text--xs text-mention-grey fr-mt-1w w-full! text-center! italic">À un clic de tout l'engagement public.</p>
          </div>
        </div>
      </div>

      <picture className="-mt-20 block w-full lg:col-start-1 lg:row-start-1 lg:mt-0 lg:w-[61.1%] lg:max-w-220 lg:justify-self-end">
        <source media="(min-width: 64rem)" srcSet={HeroBackgroundDesktop} width={1760} height={1518} />
        {/* Version 780 px (31 Ko) pour les téléphones, 1 170 px (62 Ko) pour les tablettes : l'image occupe toute la largeur sous `lg`. */}
        <img
          src={HeroBackgroundMobileSmall}
          srcSet={`${HeroBackgroundMobileSmall} 780w, ${HeroBackgroundMobile} 1170w`}
          sizes="100vw"
          alt=""
          aria-hidden="true"
          width={780}
          height={430}
          fetchPriority="high"
          className="h-auto w-full"
        />
      </picture>
    </section>
  );
}
