import type { MissionBrowse, MissionDetailResponse, NewsletterListChoice } from "@engagement/dto";
import { Link } from "react-router";

import Histoires from "~/components/landings/defis-engagement/histoires";
import Etapes from "~/components/landings/etapes";
import Hero, { HERO_IMAGE_CLASS, HERO_MIN_HEIGHT } from "~/components/landings/hero";
import LocationFilter, { type Location } from "~/components/landings/location-filter";
import Missions from "~/components/landings/missions";
import Newsletter from "~/components/layout/newsletter";
import { CMS_PARTNERS } from "~/config/cms-partners";
import Partners from "~/components/layout/partners";
import MissionsBrowser from "~/components/missions/missions-browser";
import { getLandingMissionsConfig } from "~/utils/landing-missions";
import Pictogram from "~/components/ui/pictogram";
import Accordion from "./accordion";
import Benefits from "./benefits";
import Cards from "./cards";
import Faq from "./faq";
import HeroActions, { HeroButton } from "./hero-actions";
import InlineText from "./inline-text";
import MissionDetail from "./mission-detail";
import Quotes from "./quotes";
import RichText from "./rich-text";
import Stories from "./stories";
import Table from "./table";
import Testimonials from "./testimonials";
import type { CtaSection, LandingCta, LandingName, MissionListOrder, QuizEntrySection } from "~/services/tracking/types";
import type { CmsBlock } from "~/types/cms";
import type { CarouselMission } from "~/utils/cms-missions";

import { PICTOGRAMS } from "./pictograms";

const HIGHLIGHT_GREEN = "bg-[#9ef9be] dark:bg-transparent";
const HIGHLIGHT_YELLOW = "bg-yellow-tournesol-925 dark:bg-transparent";
// Couleur de surlignage choisie dans le bloc (jaune par défaut).
const HIGHLIGHTS = { jaune: HIGHLIGHT_YELLOW, vert: HIGHLIGHT_GREEN } as const;
const BACKGROUNDS = { creme: "bg-brown-cafe-creme-975", galet: "bg-beige-gris-galet-975" } as const;

// Page de résultats chargée par le loader pour le bloc « Liste de missions filtrable ».
export type CmsBrowserResults = { missions: MissionBrowse[]; total: number; page: number; order: MissionListOrder };

// Contexte partagé par les blocs : nom de la page (tracking), chemin de retour depuis une fiche mission, missions
// chargées par le loader (par index de bloc), CTA.
export type CmsBlocksContext = {
  landing: LandingName;
  path: string;
  missionsByBlock: Record<number, CarouselMission[]>;
  missionDetailsByBlock: Record<number, MissionDetailResponse>;
  browsersByBlock: Record<number, CmsBrowserResults>;
  // La page contient une liste de missions filtrable (le hero affiche alors la recherche par localisation).
  hasMissionsBrowser: boolean;
  // Libellé des boutons « quiz » choisi dans le CMS pour la page ; null : libellés par défaut.
  ctaLabel: string | null;
  // Listes alimentées par les inscriptions à la newsletter, choisies sur la page.
  newsletterLists?: NewsletterListChoice;
  onStartQuiz: (section: QuizEntrySection) => void;
  // Recherche par adresse du hero : ouvre la mission du dispositif la plus proche, sur son adresse la plus proche.
  onLocationSearch: (dispositif: string, location: Location) => Promise<void>;
  missionsCta: (section: CtaSection, custom?: { label?: string | null; url?: string | null }) => LandingCta;
};

// Registre des blocs du CMS (`__component`) → composants de plateform. Un bloc inconnu est ignoré :
// un contenu publié avec un bloc pas encore déployé ne fait pas tomber la page.
export default function CmsBlocks({ blocks, context }: { blocks: CmsBlock[]; context: CmsBlocksContext }) {
  return blocks.map((block, index) => <Block key={`${block.__component}-${index}`} block={block} index={index} context={context} />);
}

function Block({ block, index, context }: { block: CmsBlock; index: number; context: CmsBlocksContext }) {
  // Source des inscriptions à la newsletter, déduite du slug de la page (`landing_<slug>` → `cms_<slug>`).
  const signupSource = `cms_${context.landing.slice("landing_".length)}` as const;
  switch (block.__component) {
    case "blocks.hero": {
      const { image } = block;
      const mobileImage = block.imageMobile ?? image;
      const tabletImage = block.imageTablette;
      const primary = block.primaryLabel && block.primaryUrl ? { label: block.primaryLabel, url: block.primaryUrl } : null;
      const secondary = block.secondaryLabel && block.secondaryUrl ? { label: block.secondaryLabel, url: block.secondaryUrl } : null;
      // Sans pastille ni bouton renseigné : hero historique avec le seul bouton quiz, sauf au-dessus d'une liste de
      // missions filtrable : sa recherche par localisation prend la place du bouton sur mobile et tablette (sur
      // desktop, elle est dans la colonne de filtres).
      const { searchDispositif } = block;
      const withActions = !searchDispositif && (block.tags.length > 0 || primary || secondary);
      const withQuiz = !searchDispositif && !withActions && !context.hasMissionsBrowser;
      // Recherche par localisation au-dessus d'une liste filtrable : dans le hero sur mobile, sous le hero sur tablette
      // (maquette), dans la colonne de filtres sur desktop.
      const browserSearch = !searchDispositif && context.hasMissionsBrowser;
      const hero = (
        <Hero
          badge={block.badge ?? undefined}
          kicker={block.kicker ?? undefined}
          title={block.title}
          description={<InlineText text={block.description} />}
          hint={withQuiz ? (block.hint ?? undefined) : undefined}
          onStartQuiz={withQuiz ? () => context.onStartQuiz("hero") : undefined}
          ctaLabel={context.ctaLabel ?? undefined}
          action={
            <>
              {withActions && (
                <HeroActions
                  tags={block.tags}
                  primary={primary}
                  secondary={secondary}
                  hint={block.hint}
                  ctaLabel={context.ctaLabel ?? undefined}
                  onStartQuiz={() => context.onStartQuiz("hero")}
                />
              )}
              {searchDispositif && (
                <LocationFilter
                  id="hero-recherche"
                  submitLabel={block.primaryLabel ?? context.ctaLabel ?? "Trouve ta mission"}
                  onSearch={(location) => context.onLocationSearch(searchDispositif, location)}
                  className="mb-16 max-w-149 max-lg:hidden"
                />
              )}
              {browserSearch && <LocationFilter id="hero-localisation" className="mb-8 md:hidden" />}
            </>
          }
          className={`${BACKGROUNDS[block.background ?? "creme"]} ${searchDispositif ? "overflow-visible! rounded-none! md:max-lg:pb-14" : ""} ${image ? HERO_MIN_HEIGHT : "pb-8 md:pb-11"}`}
        >
          {/* Visuel du CMS : sous le texte, en pleine largeur et collé au bas du hero sur mobile (image mobile si
              renseignée), calé en bas à droite à partir de la tablette (48em, point de rupture `md` du DSFR). */}
          {image && (
            <picture>
              <source media="(min-width: 62em)" srcSet={image.url} width={image.width ?? undefined} height={image.height ?? undefined} />
              {tabletImage && <source media="(min-width: 48em)" srcSet={tabletImage.url} width={tabletImage.width ?? undefined} height={tabletImage.height ?? undefined} />}
              <source media="(min-width: 48em)" srcSet={image.url} width={image.width ?? undefined} height={image.height ?? undefined} />
              <img
                src={mobileImage?.url}
                alt={image.alternativeText ?? ""}
                fetchPriority="high"
                width={mobileImage?.width ?? undefined}
                height={mobileImage?.height ?? undefined}
                className={HERO_IMAGE_CLASS}
              />
            </picture>
          )}
        </Hero>
      );
      if (browserSearch) {
        return (
          <div>
            {hero}
            <div className="fr-container mt-8 max-md:hidden lg:hidden">
              <LocationFilter id="hero-localisation-tablette" />
            </div>
          </div>
        );
      }
      if (!searchDispositif) return hero;
      // Recherche par adresse : sous le texte sur desktop ; sur mobile et tablette, sous le visuel, à cheval sur le bas
      // du hero (cf. maquette). Deux instances, une seule affichée selon la largeur.
      return (
        <div>
          {hero}
          <div className="fr-container relative z-20 -mt-8 lg:hidden">
            <LocationFilter
              id="hero-recherche-mobile"
              submitLabel={block.primaryLabel ?? context.ctaLabel ?? "Trouve ta mission"}
              onSearch={(location) => context.onLocationSearch(searchDispositif, location)}
            />
          </div>
        </div>
      );
    }
    case "blocks.mission-detail": {
      // Mission introuvable ou non diffusée : le bloc est ignoré.
      const mission = context.missionDetailsByBlock[index];
      return mission ? <MissionDetail mission={mission} backUrl={block.backUrl} landing={context.landing} /> : null;
    }
    case "blocks.rich-text":
      return (
        <section className="fr-container max-w-3xl">
          {block.title && (
            <h2>
              <InlineText text={block.title} highlightClassName={HIGHLIGHTS[block.highlightColor ?? "jaune"]} />
            </h2>
          )}
          <RichText nodes={block.body} highlightClassName={HIGHLIGHTS[block.highlightColor ?? "jaune"]} />
        </section>
      );
    case "blocks.checklist":
      return (
        <section className="fr-container max-w-3xl">
          <h2 className="mb-5!">
            <InlineText text={block.title} highlightClassName={HIGHLIGHTS[block.highlightColor ?? "jaune"]} />
          </h2>
          <ul className="fr-raw-list flex flex-col gap-5">
            {block.items.map((item) => (
              <li key={item.label} className="flex items-start gap-3">
                <span className="fr-icon-success-fill shrink-0 text-blue-france-sun" aria-hidden="true" />
                <div>
                  <p className="mb-0! text-lg leading-7 font-medium">{item.label}</p>
                  {item.detail && <p className="fr-text--sm mb-0! text-mention-grey">{item.detail}</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      );
    case "blocks.table":
      return <Table caption={block.caption} columns={block.columns} rows={block.rows} />;
    case "blocks.callout":
      return (
        <aside className="fr-container">
          <div className="flex items-start gap-6 border border-blue-france-950 px-6 py-8 text-title-grey dark:border-[#4a4a7d]">
            <Pictogram src={PICTOGRAMS[block.icon]} className="size-15 shrink-0" />
            <div className="[&_p]:text-lg! [&_p]:leading-7! [&_p:last-child]:mb-0!">
              <RichText nodes={block.text} />
            </div>
          </div>
        </aside>
      );
    case "blocks.quote":
      return <Quotes quotes={block.quotes} layout={block.layout} icon={block.icon ? PICTOGRAMS[block.icon] : undefined} />;
    case "blocks.cta-banner": {
      const custom = block.ctaUrl ? context.missionsCta("cta_banner", { label: block.ctaLabel, url: block.ctaUrl }) : null;
      return (
        <section className="fr-container">
          <div className="flex flex-col items-start gap-4 bg-blue-france-975 p-4 md:flex-row md:items-center md:px-10 md:py-8">
            <div className="flex-1">
              {/* Hors sommaire de la page : c'est un appel à l'action, pas une section. */}
              <h2 className="fr-h6 mb-1!" data-toc="false">
                {block.title}
              </h2>
              {block.text && <p className="fr-text--sm mb-0! text-default-grey">{block.text}</p>}
            </div>
            {/* Sans lien : le quiz (vrai lien, navigation sans JavaScript ; `onStartQuiz` réinitialise le quiz et trace le clic). */}
            <Link
              to={custom?.to ?? "/quiz/age"}
              onClick={(event) => {
                if (custom) return custom.onClick();
                event.preventDefault();
                context.onStartQuiz("cta_banner");
              }}
              className="fr-btn fr-btn--lg w-full! justify-center md:w-auto!"
            >
              {block.ctaLabel}
            </Link>
          </div>
        </section>
      );
    }
    case "blocks.image":
      // Sans texte alternatif renseigné dans la médiathèque, l'image est décorative.
      return (
        <figure className="fr-container max-w-3xl">
          <img
            src={block.image.url}
            alt={block.image.alternativeText ?? ""}
            width={block.image.width ?? undefined}
            height={block.image.height ?? undefined}
            loading="lazy"
            className="h-auto max-w-full"
          />
          {block.caption && <figcaption className="fr-text--xs mt-2">{block.caption}</figcaption>}
        </figure>
      );
    case "blocks.missions":
      return (
        <Missions
          missions={context.missionsByBlock[index] ?? []}
          cta={context.missionsCta("missions", { label: block.ctaLabel, url: block.ctaUrl })}
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_GREEN} />}
          description={block.description}
          landing={context.landing}
          blockIndex={index}
          backTo={context.path}
          examples={block.examples}
          className={block.background === "creme" ? BACKGROUNDS.creme : undefined}
          encart={block.layout === "encart"}
          emailButton={block.emailButton !== false}
        />
      );
    case "blocks.etapes":
      return (
        <Etapes
          title={block.title ?? undefined}
          description={block.description ?? undefined}
          etapes={block.items.map((item) => ({
            icon: PICTOGRAMS[item.icon],
            title: item.title,
            description: item.description,
            link: item.linkLabel && item.linkUrl ? { label: item.linkLabel, url: item.linkUrl } : undefined,
          }))}
          onStartQuiz={() => context.onStartQuiz("etapes")}
          ctaLabel={context.ctaLabel ?? undefined}
          cta={block.ctaLabel && block.ctaUrl ? <HeroButton link={{ label: block.ctaLabel, url: block.ctaUrl }} className="fr-btn--secondary fr-btn--lg" /> : undefined}
        />
      );
    case "blocks.benefits":
      return (
        <Benefits
          newsletterEmailPlaceholder={block.newsletterEmailPlaceholder}
          newsletterHint={block.newsletterHint}
          newsletterSuccess={block.newsletterSuccess}
          signupSource={signupSource}
          newsletterLists={context.newsletterLists}
          title={<InlineText text={block.title} />}
          intro={block.intro ?? undefined}
          benefices={block.benefits}
          newsletter={block.newsletterTitle ? { title: <InlineText text={block.newsletterTitle} />, text: block.newsletterText } : undefined}
        />
      );
    case "blocks.cards":
      return (
        <Cards
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_GREEN} />}
          cards={block.cards.map((card) => ({ icon: PICTOGRAMS[card.icon], title: card.title, points: card.points.split("\n").filter(Boolean) }))}
          onStartQuiz={() => context.onStartQuiz("etapes_vie")}
          cta={context.missionsCta("etapes_vie")}
        />
      );
    case "blocks.stories":
      return (
        <Stories
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_GREEN} breakClassName="hidden md:block" />}
          intro={block.intro && <InlineText text={block.intro} />}
          histoires={block.stories.map((story) => ({ ...story, image: story.image.url, logo: story.logo.url }))}
          cta={context.missionsCta("histoires")}
        />
      );
    case "blocks.testimonials":
      return <Testimonials testimonials={block.testimonials} />;
    case "blocks.faq":
      return (
        <Faq
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_YELLOW} />}
          intro={block.intro && <InlineText text={block.intro} linkClassName="fr-link fr-text--lg!" />}
          questions={block.questions.map((question) => ({ ...question, icon: PICTOGRAMS[question.icon] }))}
        />
      );
    case "blocks.accordion":
      return (
        <Accordion
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_YELLOW} />}
          left={block.align === "gauche"}
          questions={block.questions}
          linkLabel={block.linkLabel}
          linkUrl={block.linkUrl}
          teamPhotos={block.teamPhotos ?? []}
        />
      );
    case "blocks.partners":
      return (
        <Partners
          style="compact"
          title={block.title}
          description={null}
          partners={block.partners.flatMap(({ partner, description }) => {
            const known = CMS_PARTNERS[partner];
            return known ? [{ name: known.name, description: description || known.description, logo: known.logo }] : [];
          })}
        />
      );
    case "blocks.newsletter":
      return (
        <Newsletter
          title={block.title}
          subtitle={block.subtitle}
          ctaText={block.ctaText}
          hintText={block.hintText}
          signupSource={signupSource}
          newsletterLists={context.newsletterLists}
        />
      );
    case "blocks.missions-browser": {
      const results = context.browsersByBlock[index];
      if (!results) return null;
      const { filters, include, alertCard } = getLandingMissionsConfig(block);
      return (
        <MissionsBrowser
          missions={results.missions}
          total={results.total}
          page={results.page}
          listOrder={results.order}
          blockIndex={index}
          filters={filters}
          include={include}
          alertCard={alertCard}
          signupSource={signupSource}
          newsletterLists={context.newsletterLists}
          pageName={context.landing}
          backTo={context.path}
          overlapHero={false}
        />
      );
    }
    case "blocks.quote-wall":
      return (
        <Histoires
          cta={context.missionsCta("histoires", { label: block.ctaLabel, url: block.ctaUrl })}
          title={<InlineText text={block.title} highlightClassName={HIGHLIGHT_YELLOW} />}
          temoignages={block.quotes}
          images={block.quotes.map((quote) => quote.image.url)}
        />
      );
    default:
      return null;
  }
}
