import type { MissionMatchItem } from "@engagement/dto";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router";
import MatchMissionCard from "~/components/missions/match-mission-card";
import EmailMissionsModal from "~/components/results/email-missions-modal";
import LazyMissionMap from "~/components/results/lazy-mission-map";
import MatchingDebugModal, { DebugButton } from "~/components/results/matching-debug-modal";
import ProfileModal from "~/components/results/profile-modal";
import ResultsFilters from "~/components/results/results-filters";
import ResultsFiltersModal from "~/components/results/results-filters-modal";
import ResultsMissions from "~/components/results/results-missions";
import GradientBg from "~/components/ui/gradient-bg";
import Highlight from "~/components/ui/highlight";
import type { PaginationTrigger } from "~/components/ui/pagination";
import { QUIZ_FLOW } from "~/config/quiz-flow";
import { useIsMobile } from "~/hooks/useIsMobile";
import { RESULTS_PAGE_SIZE, useMissionResults } from "~/hooks/useMissionResults";
import { setQuizSessionId } from "~/services/tracking";
import { trackMissionHeartClicked, trackResultsMapPinClicked, trackResultsPageChanged, trackResultsViewed } from "~/services/tracking/events";
import type { MissionHeartLocation, ResultsPageNavigationType } from "~/services/tracking/types";
import { useQuizStore } from "~/stores/quiz";
import { userValueKeysFromScoring } from "~/utils/mission";
import { pageMeta } from "~/utils/seo";
import type { Route } from "./+types/results";

// Page de résultats personnels (un lien unique par jeune) : pas d'indexation si le lien circule.
export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  return pageMeta(location, { title: "Tes missions recommandées | TrouveTaMission.gouv.fr", robots: "noindex, follow" });
}

export async function clientLoader() {
  return null;
}

const FRANCE_CENTER: [number, number] = [46.6, 2.3];

// Mobile : bandeau de feedback après la 2e mission, alerte e-mail après la 5e (une seule sollicitation à la fois).
// Desktop : alerte après les 4 premières missions (2 rangées de la grille), pas de bandeau de feedback.
const MOBILE_FEEDBACK_BANNER_POSITION = 2;
const MOBILE_ALERT_BANNER_POSITION = 5;
const DESKTOP_ALERT_BANNER_POSITION = 4;

type MobileView = "list" | "map";

export default function ResultsPage() {
  const { userScoringId } = useParams<{ userScoringId: string }>();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  // Le store local (réponses du quiz) n'est fiable que pour le scoring que ce navigateur a créé.
  const isOwnScoring = useQuizStore((s) => s.userScoringId === userScoringId);
  const { items, userValues, userLocation, page, setPage, totalPages, totalResults, avgDistanceKmTop5, loading, pageLoading, error, statsUserScoringId } =
    useMissionResults(userScoringId);
  // Id du scoring pour lequel results.viewed a déjà été émis : changer de critères crée un nouveau
  // scoring (nouvelle URL, mêmes composants montés) et doit donc réémettre l'évènement.
  const resultsViewedFired = useRef<string | null>(null);
  // Mobile : la liste est affichée d'abord, la carte reste à un tap via le contrôle segmenté.
  const [mobileView, setMobileView] = useState<MobileView>("list");
  const [selectedMission, setSelectedMission] = useState<MissionMatchItem | null>(null);
  // Survol d'une carte de la liste : met seulement son pin en avant sur la map.
  const [hoveredMissionId, setHoveredMissionId] = useState<string | null>(null);
  // Survol d'un pin : met la carte de la liste en avant et prévisualise la mission sur la map.
  const [hoveredPinMissionId, setHoveredPinMissionId] = useState<string | null>(null);
  const [isClosingCard, setIsClosingCard] = useState(false);
  // Mission dont l'utilisateur veut recevoir la fiche par email (bouton email d'une carte) : ouvre la
  // modale en mode mission unique. On garde le publisherId pour tracer `email_mission_detail.sent`.
  const [emailMission, setEmailMission] = useState<{ missionId: string; publisherId: string; rank: number; heartLocation: MissionHeartLocation } | null>(null);
  // Carrousel mobile de cartes mission affiché au clic sur un pin.
  const carouselRef = useRef<HTMLDivElement>(null);
  const carouselScrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewControlId = useId();

  // quiz_session_id vient de l'URL ici (accès direct possible) : on l'enregistre comme super
  // property pour qu'il soit attaché à results.viewed et aux mission.clicked de cette page.
  useEffect(() => {
    if (userScoringId) setQuizSessionId(userScoringId);
  }, [userScoringId]);

  // RGAA 10.13 : le contenu additionnel affiché au survol (carte mission sur la map) doit pouvoir
  // être masqué à la touche Échap.
  useEffect(() => {
    const clearHoverOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setHoveredMissionId(null);
      setHoveredPinMissionId(null);
    };
    document.addEventListener("keydown", clearHoverOnEscape);
    return () => document.removeEventListener("keydown", clearHoverOnEscape);
  }, []);

  // Mobile : cale le carrousel sur la carte de la mission cliquée (ouverture ou clic sur un autre pin).
  useEffect(() => {
    const carousel = carouselRef.current;
    if (!carousel || !selectedMission) return;
    const card = carousel.children[items.findIndex((i) => i.mission.id === selectedMission.mission.id)] as HTMLElement | undefined;
    // offsetLeft inclut le padding horizontal du carrousel (px-6 = 24px).
    if (card) carousel.scrollLeft = card.offsetLeft - 24;
    // Paysage : la carte dépasse la hauteur de l'écran, on fait défiler la page jusqu'au carrousel s'il est sous la ligne de flottaison.
    carousel.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedMission, items]);

  // results.viewed : une fois le chargement terminé (succès), on émet l'évènement une seule fois par
  // scoring. Au re-scoring (nouvel userScoringId), on ré-émet avec l'ancien id en previous_quiz_session_id.
  // On attend `statsUserScoringId === userScoringId` : pendant le chargement doux d'un re-scoring, les
  // stats (totalResults/totalPages/avgDistance) restent celles de l'ancien scoring, à ne pas attribuer au nouveau.
  useEffect(() => {
    if (loading || error || !userScoringId || statsUserScoringId !== userScoringId || resultsViewedFired.current === userScoringId) return;
    const previousQuizSessionId = resultsViewedFired.current;
    resultsViewedFired.current = userScoringId;
    trackResultsViewed({
      totalResultsCount: totalResults,
      pageSize: RESULTS_PAGE_SIZE,
      totalPages,
      avgDistanceKmTop5,
      previousQuizSessionId,
    });
  }, [loading, error, userScoringId, statsUserScoringId, totalResults, totalPages, avgDistanceKmTop5]);

  // Mémoïsé pour garder une identité stable : sinon chaque rendu (ex. sélection d'un pin) recale la carte sur l'ensemble des pins.
  const mapCenter = useMemo<[number, number]>(() => (userLocation ? [userLocation.lat, userLocation.lon] : FRANCE_CENTER), [userLocation]);
  const userValueKeys = useMemo(() => userValueKeysFromScoring(userValues), [userValues]);

  const showMap = !loading && items.length > 0;
  const showDebug = searchParams.get("debug") === "true";

  // Mission mise en avant (survol prioritaire sur sélection) : pin coloré + carte surlignée dans la liste.
  const activeMissionId = hoveredMissionId ?? hoveredPinMissionId ?? selectedMission?.mission.id ?? null;

  // Refaire le quiz repart toujours de la première question.
  const quizHref = QUIZ_FLOW[0].route;

  // Carte mission affichée sur la map (desktop) : le survol d'un pin prévisualise la mission, le clic
  // la fixe (boutons email + fermer). Le survol d'une carte de la liste n'affiche rien sur la map.
  const hoveredPinMission = items.find((i) => i.mission.id === hoveredPinMissionId) ?? null;
  const displayedMission = hoveredPinMission ?? selectedMission;
  const displayedMissionRank = displayedMission ? (page - 1) * RESULTS_PAGE_SIZE + items.findIndex((i) => i.mission.id === displayedMission.mission.id) + 1 : 0;
  const cardIsFixed = displayedMission !== null && displayedMission.mission.id === selectedMission?.mission.id;

  // Mobile : taper la carte ferme le carrousel de la mission sélectionnée.
  const handleMapClick = () => {
    if (selectedMission) setIsClosingCard(true);
  };

  const handleMobileViewChange = (view: MobileView) => {
    setMobileView(view);
    setSelectedMission(null);
    setIsClosingCard(false);
  };

  const handleHeartClick = (mission: MissionMatchItem["mission"], rank: number, heartLocation: MissionHeartLocation) => {
    trackMissionHeartClicked({ heartLocation, missionId: mission.id, publisherId: mission.publisherId || undefined, rank });
    setEmailMission({ missionId: mission.id, publisherId: mission.publisherId ?? "", rank, heartLocation });
  };

  const handleMarkerClick = (item: MissionMatchItem) => {
    trackResultsMapPinClicked({
      missionId: item.mission.id,
      rank: (page - 1) * RESULTS_PAGE_SIZE + items.findIndex((i) => i.mission.id === item.mission.id) + 1,
      pageNumber: page,
    });
    setIsClosingCard(false);
    setSelectedMission(item);
    // Desktop : on amène aussi la carte de la liste correspondante à l'écran (elle est surlignée via activeMissionId).
    if (!isMobile) document.getElementById(`mission-${item.mission.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  // Changement de page (desktop + mobile) : trace results.page_changed puis met à jour la page. Le clic
  // sur un numéro (`direct`) devient `first`/`last` quand il vise la 1re/dernière page, comme les boutons de saut.
  const handlePageChange = (nextPage: number, trigger: PaginationTrigger) => {
    const navigationType: ResultsPageNavigationType = trigger === "direct" ? (nextPage === 1 ? "first" : nextPage === totalPages ? "last" : "direct") : trigger;
    trackResultsPageChanged({ fromPage: page, toPage: nextPage, totalPages, navigationType });
    setPage(nextPage);
    // La mission fixée/survolée appartient à l'ancienne page : on ferme l'aperçu pour ne pas tracer un
    // mission.clicked avec le nouveau page_number et un rang recalculé sur la mauvaise page (findIndex -1).
    setSelectedMission(null);
    setHoveredMissionId(null);
    setHoveredPinMissionId(null);
    // Mobile : la pagination est en bas de la liste, on remonte en haut de la page.
    if (isMobile) window.scrollTo({ top: 0 });
  };

  // Mobile : après un swipe du carrousel, sélectionne la mission de la carte visible (pin mis en avant).
  const handleCarouselScroll = () => {
    if (carouselScrollTimer.current) clearTimeout(carouselScrollTimer.current);
    carouselScrollTimer.current = setTimeout(() => {
      const carousel = carouselRef.current;
      const firstCard = carousel?.children[0] as HTMLElement | undefined;
      if (!carousel || !firstCard) return;
      // Largeur d'une carte + gap de 12px (gap-3) → index de la carte alignée par le snap.
      const index = Math.round(carousel.scrollLeft / (firstCard.offsetWidth + 12));
      const item = items[Math.max(0, Math.min(items.length - 1, index))];
      if (item && item.mission.id !== selectedMission?.mission.id) setSelectedMission(item);
    }, 150);
  };

  if (isMobile) {
    return (
      <main id="contenu" tabIndex={-1} className="flex-1">
        {/* Barre collante : filtres + bascule Liste | Carte. Au-dessus des calques Leaflet (z-index jusqu'à 1000). */}
        <div className="sticky top-0 z-1100 flex items-center gap-2 border-y border-border-default-grey bg-background p-2">
          {!error && isOwnScoring && (
            <div className="flex-1">
              <ResultsFiltersModal quizHref={quizHref} />
            </div>
          )}
          <fieldset className="fr-segmented fr-segmented--no-legend ml-auto shrink-0">
            <legend className="fr-segmented__legend">Affichage des missions</legend>
            <div className="fr-segmented__elements">
              <div className="fr-segmented__element">
                <input
                  type="radio"
                  id={`${viewControlId}-list`}
                  name={`${viewControlId}-view`}
                  value="list"
                  checked={mobileView === "list"}
                  onChange={() => handleMobileViewChange("list")}
                />
                <label className="fr-label" htmlFor={`${viewControlId}-list`}>
                  Liste
                </label>
              </div>
              <div className="fr-segmented__element">
                <input
                  type="radio"
                  id={`${viewControlId}-map`}
                  name={`${viewControlId}-view`}
                  value="map"
                  checked={mobileView === "map"}
                  onChange={() => handleMobileViewChange("map")}
                />
                <label className="fr-label" htmlFor={`${viewControlId}-map`}>
                  Carte
                </label>
              </div>
            </div>
          </fieldset>
        </div>

        {/* RGAA 9.1 : en état d'erreur le h1 est rendu dans l'alerte de ResultsMissions. En vue carte, il reste lisible par les lecteurs d'écran. */}
        {!error && (
          <h1 className={`fr-h5 mx-6! my-6! text-center! ${mobileView === "map" ? "fr-sr-only" : ""}`}>
            Découvre <Highlight>les missions</Highlight>
            <br /> qui te correspondent le mieux
          </h1>
        )}

        {mobileView === "map" && showMap ? (
          // Hauteur : écran visible moins la barre collante (60px), au moins 600px pour qu'une carte mission (≈ 350px) laisse
          // de la carte visible au-dessus d'elle (paysage, où l'écran ne fait que ~390px de haut).
          <div className="relative h-[calc(100dvh-3.75rem)] min-h-150 overflow-hidden">
            <div className="absolute inset-0 z-0" onClickCapture={handleMapClick}>
              <LazyMissionMap
                items={items}
                center={mapCenter}
                onMarkerClick={handleMarkerClick}
                activeMissionId={activeMissionId}
                focusedMissionId={selectedMission?.mission.id ?? null}
              />
            </div>

            {selectedMission && (
              <div
                className={`absolute inset-x-0 bottom-3 z-500 ${isClosingCard ? "animate-slide-down-fade" : "animate-slide-up-fade"}`}
                onAnimationEnd={() => {
                  if (!isClosingCard) return;
                  setSelectedMission(null);
                  setIsClosingCard(false);
                }}
              >
                {/* Carrousel : carte de la mission cliquée, swipe horizontal pour parcourir les autres. Fermeture en tapant la map. */}
                <div
                  ref={carouselRef}
                  onScroll={handleCarouselScroll}
                  className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 scrollbar-none [&::-webkit-scrollbar]:hidden"
                >
                  {items.map((item, index) => (
                    <div key={item.mission.id} className="relative w-full max-w-sm shrink-0 snap-center">
                      <MatchMissionCard
                        item={item}
                        section="map"
                        rank={(page - 1) * RESULTS_PAGE_SIZE + index + 1}
                        pageNumber={page}
                        userScoringId={userScoringId}
                        userValueKeys={userValueKeys}
                        onEmailClick={(mission, rank) => handleHeartClick(mission, rank, "results_map")}
                      />
                      {showDebug && <DebugButton missionId={item.mission.id} />}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <ResultsMissions
            items={items}
            page={page}
            totalPages={totalPages}
            loading={loading}
            pageLoading={pageLoading}
            error={error}
            userScoringId={userScoringId}
            userValueKeys={userValueKeys}
            showDebug={showDebug}
            alertBannerPosition={MOBILE_ALERT_BANNER_POSITION}
            feedbackBannerPosition={MOBILE_FEEDBACK_BANNER_POSITION}
            onEmailClick={(mission, rank) => handleHeartClick(mission, rank, "results_list")}
            onPageChange={handlePageChange}
          />
        )}

        <MatchingDebugModal items={items} userValues={userValues} />
        <EmailMissionsModal
          userScoringId={userScoringId}
          entryPage="results"
          missionId={emailMission?.missionId}
          publisherId={emailMission?.publisherId}
          rank={emailMission?.rank}
          heartLocation={emailMission?.heartLocation}
          open={emailMission !== null}
          onOpenChange={(open) => {
            if (!open) setEmailMission(null);
          }}
        />
      </main>
    );
  }

  return (
    <>
      <main id="contenu" tabIndex={-1}>
        {!error && isOwnScoring && <ResultsFilters />}
        <GradientBg fixed className="px-12">
          <section className="max-w-7xl mx-auto py-12">
            <div className="flex mb-6 flex-row items-center justify-between gap-4 pl-6">
              {/* RGAA 9.1 : en état d'erreur le h1 est rendu dans l'alerte de ResultsMissions. */}
              {!error && <h1 className="fr-h3 m-0!">Découvre les missions qui te correspondent le mieux</h1>}

              {isOwnScoring && <ProfileModal quizHref={quizHref} />}
            </div>
            <div className="flex flex-row">
              <div className="flex flex-col w-[55%]">
                <ResultsMissions
                  items={items}
                  page={page}
                  totalPages={totalPages}
                  loading={loading}
                  pageLoading={pageLoading}
                  error={error}
                  userScoringId={userScoringId}
                  userValueKeys={userValueKeys}
                  showDebug={showDebug}
                  alertBannerPosition={DESKTOP_ALERT_BANNER_POSITION}
                  highlightedMissionId={activeMissionId}
                  onMissionHover={setHoveredMissionId}
                  onEmailClick={(mission, rank) => handleHeartClick(mission, rank, "results_list")}
                  onPageChange={handlePageChange}
                />
              </div>
              <div className="sticky top-6 max-h-156 flex-1">
                {showMap && (
                  <div className="relative h-full overflow-hidden rounded-lg">
                    <LazyMissionMap
                      items={items}
                      center={mapCenter}
                      onMarkerClick={handleMarkerClick}
                      selectionPadding={[350, 0]}
                      activeMissionId={activeMissionId}
                      onMissionHover={setHoveredPinMissionId}
                    />

                    {displayedMission && (
                      <div className={`absolute top-4 left-4 z-500 w-[320px] ${cardIsFixed ? "" : "pointer-events-none"}`}>
                        <div className="relative">
                          <MatchMissionCard
                            item={displayedMission}
                            section="map"
                            rank={displayedMissionRank}
                            pageNumber={page}
                            userScoringId={userScoringId}
                            userValueKeys={userValueKeys}
                          />
                          {showDebug && cardIsFixed && <DebugButton missionId={displayedMission.mission.id} />}
                          {cardIsFixed && (
                            <div className="absolute right-3 top-3 z-10 flex items-center gap-2">
                              <button
                                type="button"
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-background! shadow-md"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  handleHeartClick(displayedMission.mission, displayedMissionRank, "results_map");
                                }}
                                aria-label="Recevoir cette mission par e-mail"
                                title="Recevoir cette mission par e-mail"
                              >
                                <i className="fr-icon-heart-line fr-icon--sm" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                className="flex h-8 w-8 items-center justify-center rounded-full bg-background! shadow-md"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  setSelectedMission(null);
                                }}
                                aria-label="Fermer la carte"
                              >
                                <i className="fr-icon-close-line fr-icon--sm" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
          <MatchingDebugModal items={items} userValues={userValues} />
        </GradientBg>
      </main>
      <EmailMissionsModal
        userScoringId={userScoringId}
        entryPage="results"
        missionId={emailMission?.missionId}
        publisherId={emailMission?.publisherId}
        rank={emailMission?.rank}
        heartLocation={emailMission?.heartLocation}
        open={emailMission !== null}
        onOpenChange={(open) => {
          if (!open) setEmailMission(null);
        }}
      />
    </>
  );
}
