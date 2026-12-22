import { buildMissionBrowseTags, getDomainLabel } from "@engagement/dto";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";

import MissionCard from "~/components/missions/mission-card";
import EmailMissionsModal from "~/components/results/email-missions-modal";
import Carousel from "~/components/ui/carousel";
import { trackMissionClickedFromBrowse, trackMissionHeartClicked } from "~/services/tracking/events";
import type { LandingCta, LandingName, MissionDetailNavState } from "~/services/tracking/types";
import type { CarouselMission } from "~/utils/cms-missions";
import { buildMissionBrowseHref } from "~/utils/mission";

// Carrousel de missions (issues du loader de la landing) dans un bandeau coloré. `landing` nomme la page
// pour le tracking, `backTo` est son chemin, pour revenir à la landing depuis la fiche mission.
// `examples` : les cartes ne sont que des exemples, sans lien vers la fiche, ni bouton email, ni tags.
// `encart` (pages dispositif) : fond bleu, titre plus petit, 3 missions côte à côte (défilables sur mobile), sans carrousel.
export default function Missions({
  missions,
  cta,
  title,
  description,
  landing,
  blockIndex,
  backTo,
  examples = false,
  className = "bg-beige-gris-galet-975",
  encart = false,
  emailButton = true,
}: {
  missions: CarouselMission[];
  cta: LandingCta;
  title: ReactNode;
  description?: ReactNode;
  landing: LandingName;
  // Index du bloc dans la page CMS (tracking des clics) ; absent hors page CMS.
  blockIndex?: number;
  backTo: string;
  examples?: boolean;
  className?: string;
  encart?: boolean;
  // Bouton cœur des cartes : recevoir la mission par e-mail.
  emailButton?: boolean;
}) {
  const [emailMissionId, setEmailMissionId] = useState<string | null>(null);

  if (!missions.length) return null;

  const renderCard = (mission: CarouselMission, index: number) => (
    <MissionCard
      key={mission.id}
      image={mission.photo ?? mission.organizationLogo ?? mission.domainLogo}
      domainLabel={getDomainLabel(mission.domain)}
      title={mission.title}
      to={examples ? undefined : buildMissionBrowseHref(mission)}
      state={{ entrySource: landing, backTo } satisfies MissionDetailNavState}
      onClick={() =>
        trackMissionClickedFromBrowse(mission, {
          section: "missions_carousel",
          entryPage: landing,
          opensExternal: false,
          rank: index + 1,
          blockIndex,
          slotType: mission.slotType,
        })
      }
      tags={examples ? undefined : buildMissionBrowseTags(mission)}
      publisherName={mission.publisherName}
      publisherLogo={mission.publisherLogo}
      onEmailClick={
        examples || !emailButton
          ? undefined
          : () => {
              trackMissionHeartClicked({ heartLocation: landing, missionId: mission.id });
              setEmailMissionId(mission.id);
            }
      }
    />
  );

  // Pas de `userScoringId` : le visiteur n'a pas fait le quiz, l'envoi porte sur la seule mission choisie.
  const emailModal = (
    <EmailMissionsModal
      userScoringId={undefined}
      entryPage={landing}
      missionId={emailMissionId ?? undefined}
      heartLocation={landing}
      open={emailMissionId !== null}
      onOpenChange={(open) => !open && setEmailMissionId(null)}
    />
  );

  if (encart) {
    return (
      <section className="fr-container">
        <div className="flex flex-col items-start gap-2 bg-blue-france-975 p-4 md:gap-4 md:p-8">
          {/* Hors sommaire de la page : c'est un encart, pas une section. */}
          <h2 className="fr-h4 mb-0!" data-toc="false">
            {title}
          </h2>
          {description && <p className="mb-0!">{description}</p>}
          <Carousel
            label="Missions mises en avant"
            previousLabel="Voir les missions précédentes"
            nextLabel="Voir les missions suivantes"
            className="w-full"
            listClassName="md:grid md:grid-cols-3 md:gap-4! md:mx-0! md:px-0! md:py-2!"
            itemClassName="w-66.5 md:w-auto"
          >
            {missions.slice(0, 3).map(renderCard)}
          </Carousel>
          <Link to={cta.to} onClick={cta.onClick} className="fr-btn fr-btn--secondary fr-btn--lg w-full! justify-center md:w-auto!">
            {cta.label}
          </Link>
          {emailModal}
        </div>
      </section>
    );
  }

  return (
    // `overflow-x-clip` : le carrousel dépasse jusqu'au bord de l'écran, sans créer de scroll horizontal.
    <section className="overflow-x-clip">
      <div className="fr-container">
        {/* Le bandeau est pleine largeur sur mobile, puis contenu à partir de la tablette (cf. maquette). */}
        <div className={`@container mx-[calc(50%-50vw)] px-4 py-6 md:mx-0 md:px-6 lg:px-24 md:py-14! ${className}`}>
          <h2 className="fr-h1 mb-4!">{title}</h2>
          {description && <p className="fr-text--lead mb-4! md:mb-6! lg:mb-8!">{description}</p>}

          <Carousel
            label="Missions mises en avant"
            previousLabel="Voir les missions précédentes"
            nextLabel="Voir les missions suivantes"
            // Débord jusqu'aux bords de l'écran des deux côtés : la marge négative (50vw - 50cqw, soit l'écart entre
            // le bandeau et le bord de l'écran) est compensée par un padding identique, donc les cartes restent
            // alignées sur le titre. `cqw` (le bandeau est un conteneur) plutôt que `%`, que `scroll-padding`
            // calculerait sur la liste elle-même.
            listClassName="ml-[calc(50cqw-50vw)]! mr-[calc(50cqw-50vw)]! pl-[calc(50vw-50cqw)]! pr-[calc(50vw-50cqw)]! scroll-pl-[calc(50vw-50cqw)]!"
            itemClassName="w-[85vw] max-w-[384px] md:w-[384px]"
            action={
              <Link to={cta.to} onClick={cta.onClick} className="fr-btn fr-btn--secondary fr-btn--lg w-full! justify-center md:w-auto!">
                {cta.label}
              </Link>
            }
          >
            {missions.map(renderCard)}
          </Carousel>

          {emailModal}
        </div>
      </div>
    </section>
  );
}
