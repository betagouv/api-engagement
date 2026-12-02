import MissionGendarmerie from "~/assets/images/home/mission-gendarmerie.webp";
import MissionPolice from "~/assets/images/home/mission-police.webp";
import MissionPrevention from "~/assets/images/home/testimonial-prevention-1.webp";
import MissionAsc from "~/assets/images/home/mission-asc.webp";
import MissionJva from "~/assets/images/home/mission-jva.webp";
import MissionSpv from "~/assets/images/home/mission-spv.webp";
import AscLogo from "~/assets/images/logo/asc-logo.png";
import GendarmerieLogo from "~/assets/images/logo/gendarmerie-logo.png";
import JvaLogo from "~/assets/images/logo/jva-logo.png";
import PoliceLogo from "~/assets/images/logo/police-nationale-logo.png";
import RocLogo from "~/assets/images/logo/roc-logo.png";
import SpvLogo from "~/assets/images/logo/spv-logo.png";
import MissionCard from "~/components/missions/mission-card";
import Carousel from "~/components/ui/carousel";

// Fausses missions illustratives (maquette Figma) : ni données de l'API, ni lien.
const EXAMPLES = [
  { title: "Devenir sapeur-pompier volontaire", image: MissionSpv, publisherName: "Sapeurs pompiers volontaires", publisherLogo: SpvLogo },
  { title: "Développer le lien social des aînés", image: MissionAsc, publisherName: "Service Civique", publisherLogo: AscLogo },
  { title: "Intégrer les forces terrestres", image: MissionPrevention, publisherName: "La réserve des armées", publisherLogo: RocLogo },
  { title: "Je participe à la collecte de produits", image: MissionJva, publisherName: "Je Veux Aider", publisherLogo: JvaLogo },
  { title: "Je deviens réserviste de la Gendarmerie Nationale", image: MissionGendarmerie, publisherName: "Réserve de la Gendarmerie Nationale", publisherLogo: GendarmerieLogo },
  { title: "Je deviens réserviste de la Police nationale", image: MissionPolice, publisherName: "Réserve Opérationnelle de la Police Nationale", publisherLogo: PoliceLogo },
];

export default function MissionExamples() {
  return (
    <section className="relative z-10 pt-4 md:pt-8" aria-label="Exemples de missions d'engagement">
      {/* RGAA 9.1 : titre de section masqué — les titres de cartes sont des <h3>, sans saut depuis le h1 du hero. */}
      <h2 className="fr-sr-only">Exemples de missions d'engagement</h2>
      <div className="fr-container">
        <Carousel
          label="Exemples de missions d'engagement"
          previousLabel="Voir les missions précédentes"
          nextLabel="Voir les missions suivantes"
          listClassName="-ml-32! scroll-pl-32! pl-32! mr-[calc(50%-50vw)]! md:gap-4!"
          itemClassName="w-[80vw] max-w-84 md:w-84"
        >
          {EXAMPLES.map((example) => (
            <MissionCard key={example.title} domainLabel={null} {...example} />
          ))}
        </Carousel>
      </div>
    </section>
  );
}
