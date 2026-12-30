import MailSendSvg from "@gouvfr/dsfr/dist/artwork/pictograms/digital/mail-send.svg?url";
import SearchSvg from "@gouvfr/dsfr/dist/artwork/pictograms/digital/search.svg?url";
import SelfTrainingSvg from "@gouvfr/dsfr/dist/artwork/pictograms/digital/self-training.svg?url";

import type { ReactNode } from "react";

import InlineText from "~/components/cms/inline-text";
import Carousel from "~/components/ui/carousel";
import Highlight from "~/components/ui/highlight";

const HIGHLIGHT_CLASS = "bg-[#fbe769] dark:bg-transparent";

export type Etape = { icon: string; title: string; description: string; link?: { label: string; url: string } };

// Wording par défaut (« Les défis de l'engagement ») ; une landing peut passer le sien via `etapes`.
const ETAPES: Etape[] = [
  { icon: SelfTrainingSvg, title: "Réponds en trois minutes", description: "Le formulaire du gouv le plus court de ta vie" },
  { icon: SearchSvg, title: "Découvre les missions", description: "On te montre celles qui vont te plaire." },
  { icon: MailSendSvg, title: "Ton engagement commence ici", description: "On te met en relation avec le service public qui mobilise" },
];

// Desktop : toutes les cartes sur la même ligne (50 % pour 2, 33 % pour 3, 25 % pour 4 — à partir de `lg`, 4 cartes étant trop serrées en tablette).
const LAYOUTS: Record<number, { list: string; item: string }> = {
  2: { list: "md:mx-0! md:px-0! md:scroll-px-0! md:grid md:grid-cols-2 md:overflow-visible", item: "w-[85vw] max-w-[330px] md:w-auto md:max-w-none" },
  3: { list: "md:mx-0! md:px-0! md:scroll-px-0! md:grid md:grid-cols-3 md:overflow-visible", item: "w-[85vw] max-w-[330px] md:w-auto md:max-w-none" },
  4: { list: "lg:mx-0! lg:px-0! lg:scroll-px-0! lg:grid lg:grid-cols-4 lg:overflow-visible", item: "w-[85vw] max-w-[330px] lg:w-auto lg:max-w-none" },
};

// Sans `onStartQuiz`, pas de CTA quiz sous les étapes ; `cta` le remplace par un autre bouton (ex. lien du CMS).
// `ctaLabel` : libellé du CTA quiz (tutoiement par défaut ; une landing en vouvoiement passe le sien).
// `title` : titre du CMS (`==surlignage==`) ; sans lui, « N étapes pour passer à l'action ! ».
export default function Etapes({
  onStartQuiz,
  etapes = ETAPES,
  cta,
  ctaLabel = "Trouve ta mission",
  title,
  description,
}: {
  onStartQuiz?: () => void;
  etapes?: Etape[];
  cta?: ReactNode;
  ctaLabel?: string;
  title?: string;
  description?: string;
}) {
  const layout = LAYOUTS[etapes.length] ?? LAYOUTS[3];

  return (
    <section className="fr-container">
      <h2 className="fr-h1 text-center mb-4! md:mb-8!">
        {title ? (
          <InlineText text={title} highlightClassName={HIGHLIGHT_CLASS} />
        ) : (
          <>
            {etapes.length} étapes pour <Highlight className={HIGHLIGHT_CLASS}>passer à l'action</Highlight> !
          </>
        )}
      </h2>
      {description && <p className="text-title-grey mx-auto! mb-4! max-w-3xl text-center whitespace-pre-line md:mb-8!">{description}</p>}

      <Carousel
        label={`Les ${etapes.length} étapes pour passer à l'action`}
        ordered
        previousLabel="Voir l'étape précédente"
        nextLabel="Voir l'étape suivante"
        // En grille plus rien ne défile : `overflow-visible` évite de rogner l'ombre des cartes sur les côtés.
        listClassName={layout.list}
        itemClassName={layout.item}
        action={
          cta ??
          (onStartQuiz && (
            <button type="button" onClick={onStartQuiz} className="fr-btn fr-btn--secondary fr-btn--lg w-full! justify-center md:w-auto!">
              {ctaLabel}
            </button>
          ))
        }
      >
        {etapes.map((etape) => (
          <div key={etape.title} className="bg-background flex h-full flex-col items-center gap-4! px-6! py-9! text-center shadow-tile">
            <div className="bg-blue-france-975 flex size-24 items-center justify-center rounded-full">
              <img loading="lazy" src={etape.icon} alt="" aria-hidden="true" className="size-18 dark:rounded-full dark:bg-white" />
            </div>
            <div>
              <h3 className="fr-h6 text-title-grey mb-1!">{etape.title}</h3>
              <p className="text-title-grey mb-0!">{etape.description}</p>
            </div>
            {/* `mt-auto` aligne les liens en bas des cartes, quelle que soit la longueur des textes. */}
            {etape.link && <EtapeLink link={etape.link} />}
          </div>
        ))}
      </Carousel>
    </section>
  );
}

// Lien externe : nouvel onglet signalé par l'icône et le titre (RGAA 13.2).
function EtapeLink({ link }: { link: { label: string; url: string } }) {
  const external = /^https?:\/\//i.test(link.url);
  return (
    <a
      href={link.url}
      {...(external && { target: "_blank", rel: "noopener noreferrer", title: `${link.label} - nouvelle fenêtre` })}
      className={`fr-link fr-link--icon-right mt-auto! ${external ? "fr-icon-external-link-line" : "fr-icon-arrow-right-line"}`}
    >
      {link.label}
    </a>
  );
}
