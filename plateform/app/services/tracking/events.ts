import type { MissionBrowse, MissionDetailResponse, MissionMatchItem } from "@engagement/dto";
import { resolveTrancheAgeValues } from "@engagement/taxonomy";

import { QUIZ_FLOW_VERSION, type StepId } from "~/config/quiz-flow";
import type { QuizAnswers } from "~/types/quiz";
import type { BetaBannerSource } from "~/utils/beta-banner";

import { track } from "./index";
import type {
  CtaDestination,
  CtaPageName,
  CtaSection,
  EmailCaptureErrorType,
  EmailCaptureSignupSource,
  EmailCaptureSkipMethod,
  EmailMissionDetailEntrySource,
  EmailMissionsEntryPage,
  CarouselSlotType,
  EventCategory,
  LandingName,
  MissionClickedEntryPage,
  MissionListOrder,
  MissionHeartLocation,
  MissionClickedPayload,
  MissionClickedSection,
  MissionDetailEntrySource,
  MissionsFilterType,
  PageViewedPageName,
  QuizCompletionType,
  QuizEmailOutcome,
  QuizEntrySection,
  QuizEntrySource,
  ResultsPageNavigationType,
} from "./types";
import { buildQuizPath, countAnsweredSteps, resolveAnswerValue, resolveGeoProps } from "./utils";

// Catalogue des évènements métier tracés côté front : nom de l'évènement + forme des propriétés
// (spec produit, propriétés en snake_case côté PostHog). Les types vivent dans ./types, les helpers
// dans ./utils.
//
// Note : distinct_id, quiz_attempt_id et quiz_session_id sont des super properties PostHog attachées
// automatiquement à TOUS les évènements (cf. tracking/index.ts) — inutile de les répéter ici.
// Les propriétés optionnelles peuvent être passées à `undefined` : `track()` retire les clés vides.

// Catégorie de chaque évènement (documentation/priorisation, non transmise à PostHog).
export const EVENT_CATALOG = {
  "page.viewed": "lifecycle",
  "cta.clicked": "feature_usage",
  "nav.clicked": "feature_usage",
  "quiz.started": "lifecycle",
  "quiz.step_completed": "core_value",
  "quiz.completed": "core_value",
  "quiz.shortcut_taken": "feature_usage",
  "quiz.back_navigated": "feature_usage",
  "results.viewed": "core_value",
  "results_filter.applied": "core_value",
  "results.page_changed": "feature_usage",
  "results_map.pin_clicked": "feature_usage",
  "results.recap_opened": "feature_usage",
  "mission.clicked": "core_value",
  "mission_detail.viewed": "feature_usage",
  "missions_filter.applied": "feature_usage",
  "mission_heart.clicked": "feature_usage",
  "email_capture.viewed": "feature_usage",
  "email_capture.submitted": "core_value",
  "email_capture.failed": "feature_usage",
  "email_capture.skipped": "feature_usage",
  "email_missions.sent": "feature_usage",
  "email_mission_detail.sent": "feature_usage",
  "beta_banner.clicked": "feature_usage",
} satisfies Record<string, EventCategory>;

// ============================================================================
// page.viewed
// ============================================================================

// `page.viewed` (lifecycle) : visite d'une page (pageview manuel, capture_pageview désactivé).
// Sur /missions, `activeFilters` liste les filtres actifs au chargement (ex. ["tranche_age:moins_18_ans"])
// et `filtersPreselected` distingue une liste déjà filtrée par l'URL d'un filtrage utilisateur.
export function trackPageViewed(params: { pageName: PageViewedPageName; activeFilters?: string[]; filtersPreselected?: boolean }): void {
  track("page.viewed", {
    page_name: params.pageName,
    active_filters: params.activeFilters,
    filters_preselected: params.filtersPreselected,
  });
}

// ============================================================================
// cta.clicked
// ============================================================================

// `cta.clicked` (feature_usage) : clic sur un CTA d'une landing. `cta_destination` est la propriété clé
// de comparaison ; `cta_label` isole l'effet du wording, `destination_path` vérifie l'URL réellement visée.
export function trackCtaClicked(params: { pageName: CtaPageName; ctaSection: CtaSection; ctaLabel: string; ctaDestination: CtaDestination; destinationPath: string }): void {
  track("cta.clicked", {
    page_name: params.pageName,
    cta_section: params.ctaSection,
    cta_label: params.ctaLabel,
    cta_destination: params.ctaDestination,
    destination_path: params.destinationPath,
  });
}

// `nav.clicked` (feature_usage) : clic sur une entrée de la navigation principale. `nav_item` est stable (cible du CMS ou URL),
// `nav_label` et `nav_slug` suivent le libellé et le slug courants pour la lecture ; `origin_page` = chemin de la page d'où part le clic.
export function trackNavClicked(params: { navItem: string; navLabel: string; navSlug?: string; destinationPath: string; originPage: string }): void {
  track("nav.clicked", {
    nav_item: params.navItem,
    nav_label: params.navLabel,
    nav_slug: params.navSlug,
    destination_path: params.destinationPath,
    origin_page: params.originPage,
  });
}

// ============================================================================
// mission.clicked
// ============================================================================

// `mission.clicked` (core_value) : clic sur une carte mission (résultats, liste, homepage, similarité).
function trackMissionClicked(payload: MissionClickedPayload): void {
  track("mission.clicked", { ...payload });
}

// Clic depuis un résultat de matching (sections list / map / similar) : navigation interne
// vers le détail → `opens_external: false`.
export function trackMissionClickedFromMatch(
  item: MissionMatchItem,
  context: {
    section: Extract<MissionClickedSection, "list" | "map" | "similar">;
    entryPage: MissionClickedEntryPage;
    rank: number | null;
    // Numéro de page de la liste paginée (null hors résultats paginés, ex. missions similaires).
    pageNumber?: number | null;
  },
): void {
  trackMissionClicked({
    mission_id: item.mission.id,
    publisher_id: item.mission.publisherId ?? "",
    publisher_name: item.mission.publisherName ?? "",
    section: context.section,
    rank: context.rank,
    page_number: context.pageNumber ?? null,
    mission_domain: item.mission.domain,
    mission_type: item.match.values.find((value) => value.taxonomyKey === "type_mission")?.taxonomyValueKey ?? null,
    opens_external: false,
    // Spec : distance pertinente uniquement pour les résultats géolocalisés (list/map), pas la similarité.
    distance_km: context.section === "similar" ? null : (item.mission.location.distanceKm ?? null),
    entry_page: context.entryPage,
  });
}

// Clic depuis une mission "browse" (liste /missions ou exemples de la homepage).
export function trackMissionClickedFromBrowse(
  mission: MissionBrowse,
  context: {
    section: Extract<MissionClickedSection, "missions_list" | "homepage_examples" | "missions_carousel" | "missions_browser">;
    entryPage: MissionClickedEntryPage;
    opensExternal: boolean;
    // Position ordinale (1-based) quand la liste est ordonnée (ex. carrousel d'une landing) ; null sinon.
    rank?: number | null;
    // Numéro de page quand la liste est paginée (ex. liste filtrable d'une landing) ; null sinon.
    pageNumber?: number | null;
    // Landings : index du bloc dans la page, position dans la page, ordre de la liste, origine (carrousel) et filtres actifs.
    blockIndex?: number | null;
    positionInPage?: number | null;
    listOrder?: MissionListOrder | null;
    slotType?: CarouselSlotType | null;
    activeFilters?: string[];
  },
): void {
  trackMissionClicked({
    mission_id: mission.id,
    publisher_id: mission.publisherId ?? "",
    publisher_name: mission.publisherName ?? "",
    organization_name: mission.organizationName,
    section: context.section,
    rank: context.rank ?? null,
    page_number: context.pageNumber ?? null,
    mission_domain: mission.domain,
    // Pas de scoring sur le flux browse → type_mission indisponible ici.
    mission_type: null,
    opens_external: context.opensExternal,
    distance_km: null,
    entry_page: context.entryPage,
    block_index: context.blockIndex,
    position_in_page: context.positionInPage,
    list_order: context.listOrder,
    slot_type: context.slotType,
    active_filters: context.activeFilters?.length ? context.activeFilters : undefined,
  });
}

// Clic sur le CTA "Découvrir la mission" de la fiche détail : redirige vers le site annonceur
// (`opens_external: true`). `section`/`entry_page` = "mission_detail" pour distinguer ce clic de ceux
// des cartes de la liste /missions.
export function trackMissionClickedFromDetail(mission: MissionDetailResponse): void {
  trackMissionClicked({
    mission_id: mission.id,
    publisher_id: mission.publisherId ?? "",
    publisher_name: mission.publisherName ?? "",
    section: "mission_detail",
    rank: null,
    page_number: null,
    mission_domain: mission.domain,
    mission_type: mission.type,
    opens_external: true,
    distance_km: null,
    entry_page: "mission_detail",
  });
}

// ============================================================================
// Évènements quiz
// ============================================================================

// Tous les évènements quiz remontent `quiz_version` (version active du parcours, cf. config/quiz-flow)
// pour pouvoir segmenter les analytics par version.

// `quiz.started` (lifecycle) : chargement du premier step, début d'une tentative. `entrySection` (landings)
// précise le bloc d'où part le CTA quiz quand l'info est transmise dans le state de navigation.
export function trackQuizStarted(params: { entrySource: QuizEntrySource; entrySection?: QuizEntrySection }): void {
  track("quiz.started", { entry_source: params.entrySource, entry_section: params.entrySection, quiz_version: QUIZ_FLOW_VERSION });
}

// `quiz.step_completed` (core_value) : à chaque validation d'étape (goNext).
// answer_value remonte la réponse de chaque étape (cf. resolveAnswerValue). Pour les étapes
// géolocalisées (localisation), les coordonnées/CP brutes sont ajoutées via resolveGeoProps.
export function trackQuizStepCompleted(params: { stepName: StepId; answers: QuizAnswers; stepIndex: number; totalVisibleSteps: number }): void {
  const answer = params.answers[params.stepName];

  track("quiz.step_completed", {
    quiz_version: QUIZ_FLOW_VERSION,
    step_name: params.stepName,
    quiz_path: buildQuizPath(params.answers),
    step_index: params.stepIndex,
    total_visible_steps: params.totalVisibleSteps,
    answer_value: resolveAnswerValue(answer),
    ...resolveGeoProps(answer),
  });
}

// `quiz.completed` (core_value) : fin du quiz, à la sortie de l'étape email (arrivée sur les résultats).
// `quiz_duration_ms` inclut donc le temps passé sur l'étape email.
export function trackQuizCompleted(params: { answers: QuizAnswers; completionType: QuizCompletionType; quizStartedAt: number; emailOutcome: QuizEmailOutcome }): void {
  const { answers } = params;
  const trancheAge = answers["tranche_age"];

  track("quiz.completed", {
    quiz_version: QUIZ_FLOW_VERSION,
    completion_type: params.completionType,
    email_outcome: params.emailOutcome,
    quiz_path: buildQuizPath(answers),
    steps_completed_count: countAnsweredSteps(answers),
    has_localisation: answers["localisation"]?.type === "params",
    age_bracket:
      trancheAge?.type === "params"
        ? resolveTrancheAgeValues({
            ...trancheAge.params,
            handicap: false,
          }).pop()
        : null,
    quiz_duration_ms: Date.now() - params.quizStartedAt,
  });
}

// `quiz.shortcut_taken` (feature_usage) : clic sur "Voir mes résultats" (raccourci depuis une étape).
export function trackQuizShortcutTaken(params: { fromStepName: StepId; fromStepIndex: number; answers: QuizAnswers }): void {
  track("quiz.shortcut_taken", {
    quiz_version: QUIZ_FLOW_VERSION,
    from_step_name: params.fromStepName,
    from_step_index: params.fromStepIndex,
    steps_completed_count: countAnsweredSteps(params.answers),
  });
}

// `quiz.back_navigated` (feature_usage) : clic sur le bouton "Retour" dans le quiz.
export function trackQuizBackNavigated(params: { fromStepName: StepId; fromStepIndex: number }): void {
  track("quiz.back_navigated", {
    quiz_version: QUIZ_FLOW_VERSION,
    from_step_name: params.fromStepName,
    from_step_index: params.fromStepIndex,
  });
}

// ============================================================================
// results.viewed
// ============================================================================

// `results.viewed` (core_value) : chargement de la page /results avec ses missions. Ré-émis après un
// re-scoring (nouveau quiz_session_id) : `previousQuizSessionId` porte alors l'ancien scoring.
export function trackResultsViewed(params: {
  totalResultsCount: number;
  pageSize: number;
  totalPages: number;
  avgDistanceKmTop5?: number | null;
  previousQuizSessionId?: string | null;
}): void {
  track("results.viewed", {
    has_results: params.totalResultsCount > 0,
    total_results_count: params.totalResultsCount,
    page_size: params.pageSize,
    total_pages: params.totalPages,
    avg_distance_km_top5: params.avgDistanceKmTop5 ?? null,
    // Présent uniquement lors d'une ré-émission suite à un re-scoring → sinon clé omise.
    previous_quiz_session_id: params.previousQuizSessionId ?? undefined,
  });
}

// `results_filter.applied` (core_value) : validation d'un changement de réponse via une chip de filtre
// en page de résultats (re-scoring). Un évènement par filtre modifié dans le lot d'application.
export function trackResultsFilterApplied(params: { filterStepName: StepId; previousValue?: string | string[]; newValue: string | string[]; modifiedFilterCount: number }): void {
  track("results_filter.applied", {
    filter_step_name: params.filterStepName,
    previous_value: params.previousValue,
    new_value: params.newValue,
    modified_filter_count: params.modifiedFilterCount,
  });
}

// `results.page_changed` (feature_usage) : navigation dans la pagination des résultats.
export function trackResultsPageChanged(params: { fromPage: number; toPage: number; totalPages: number; navigationType: ResultsPageNavigationType }): void {
  track("results.page_changed", {
    from_page: params.fromPage,
    to_page: params.toPage,
    total_pages: params.totalPages,
    navigation_type: params.navigationType,
  });
}

// `results_map.pin_clicked` (feature_usage) : clic sur un pin de la carte → aperçu de la mission.
export function trackResultsMapPinClicked(params: { missionId: string; rank?: number | null; pageNumber: number }): void {
  track("results_map.pin_clicked", {
    mission_id: params.missionId,
    rank: params.rank ?? undefined,
    page_number: params.pageNumber,
  });
}

// `results.recap_opened` (feature_usage) : ouverture de la modale « Ce qu'on a compris de toi »
// (bouton « Ton profil » en page de résultats).
export function trackResultsRecapOpened(): void {
  track("results.recap_opened", {});
}

// ============================================================================
// mission_detail.viewed
// ============================================================================

// `mission_detail.viewed` (feature_usage) : chargement de la fiche d'une mission.
export function trackMissionDetailViewed(params: {
  missionId: string;
  publisherId: string;
  publisherName: string;
  entrySource: MissionDetailEntrySource;
  rank?: number | null;
}): void {
  track("mission_detail.viewed", {
    mission_id: params.missionId,
    publisher_id: params.publisherId,
    publisher_name: params.publisherName,
    entry_source: params.entrySource,
    // rank pertinent uniquement pour les sources results_* → sinon clé omise.
    rank: params.rank ?? undefined,
  });
}

// ============================================================================
// missions_filter.applied
// ============================================================================

// `missions_filter.applied` (feature_usage) : sélection d'une valeur de filtre sur /missions.
// Émis après le retour de la recherche : results_count = nombre de missions après application du filtre.
// `missions.page_changed` (feature_usage) : navigation dans la pagination d'une liste de missions (landing).
export function trackMissionsPageChanged(params: { pageName: "missions_list" | LandingName; fromPage: number; toPage: number; totalPages: number }): void {
  track("missions.page_changed", {
    page_name: params.pageName,
    from_page: params.fromPage,
    to_page: params.toPage,
    total_pages: params.totalPages,
  });
}

export function trackMissionsFilterApplied(params: { filterType: MissionsFilterType; filterValue: string; activeFilterCount: number; resultsCount: number }): void {
  track("missions_filter.applied", {
    filter_type: params.filterType,
    filter_value: params.filterValue,
    active_filter_count: params.activeFilterCount,
    results_count: params.resultsCount,
  });
}

// ============================================================================
// Emails
// ============================================================================

// `mission_heart.clicked` (feature_usage) : clic sur un cœur, avant l'ouverture de la modale « Reçois cette mission par e-mail ».
// `publisherId` et `rank` ne sont connus que sur les résultats.
export function trackMissionHeartClicked(params: { heartLocation: MissionHeartLocation; missionId: string; publisherId?: string; rank?: number }): void {
  track("mission_heart.clicked", { heart_location: params.heartLocation, mission_id: params.missionId, publisher_id: params.publisherId, rank: params.rank });
}

// Contexte d'un point de collecte d'email. `quiz` porte `completion_type` (recopié car `quiz_attempt_id` est retiré en
// cookieless, impossible de joindre `quiz.shortcut_taken`) ; `save_mission` (cœur) et `mission_detail` (fiche) décrivent la mission
// envoyée (`publisherId` et `rank` absents hors résultats, ex. landings). `heartLocation` : emplacement du cœur, seulement pour `save_mission`.
export type EmailCaptureContext =
  | { signupSource: "quiz"; completionType: QuizCompletionType }
  | { signupSource: "result_list" | "landing_accompagnateurs" }
  | {
      signupSource: "save_mission" | "mission_detail";
      missionId: string;
      publisherId?: string;
      rank?: number;
      entrySource?: EmailMissionDetailEntrySource;
      heartLocation?: MissionHeartLocation;
    };

function emailCaptureProps(context: EmailCaptureContext) {
  switch (context.signupSource) {
    case "quiz":
      return { signup_source: "quiz", quiz_version: QUIZ_FLOW_VERSION, completion_type: context.completionType };
    case "result_list":
    case "landing_accompagnateurs":
      return { signup_source: context.signupSource };
    case "save_mission":
    case "mission_detail":
      return {
        signup_source: context.signupSource,
        mission_id: context.missionId,
        publisher_id: context.publisherId,
        rank: context.rank,
        entry_source: context.entrySource,
        heart_location: context.heartLocation,
      };
  }
}

// `email_capture.viewed` (feature_usage) : un point de collecte est affiché (étape quiz, encart à 50 % visible, modale du cœur ouverte).
export function trackEmailCaptureViewed(context: EmailCaptureContext): void {
  track("email_capture.viewed", emailCaptureProps(context));
}

// `email_capture.submitted` (core_value) : email accepté par l'API, contact créé/mis à jour dans Brevo. Référence pour compter
// les emails collectés : 1 inscription = 1 évènement (les `.sent` décrivent l'envoi, ne pas les additionner).
export function trackEmailCaptureSubmitted(context: EmailCaptureContext): void {
  track("email_capture.submitted", emailCaptureProps(context));
}

// `email_capture.failed` (feature_usage) : soumission refusée (validation locale ou erreur API). `missionId` et `heartLocation`
// seulement depuis la modale d'une mission.
export function trackEmailCaptureFailed(params: {
  signupSource: EmailCaptureSignupSource;
  errorType: EmailCaptureErrorType;
  missionId?: string;
  heartLocation?: MissionHeartLocation;
}): void {
  track("email_capture.failed", { signup_source: params.signupSource, error_type: params.errorType, mission_id: params.missionId, heart_location: params.heartLocation });
}

// `email_capture.skipped` (feature_usage) : sortie sans email. Pas de skip pour l'encart des résultats, qui est passif.
export function trackEmailCaptureSkipped(
  context: Extract<EmailCaptureContext, { signupSource: "quiz" | "save_mission" | "mission_detail" }>,
  skipMethod: EmailCaptureSkipMethod,
): void {
  track("email_capture.skipped", {
    signup_source: context.signupSource,
    skip_method: skipMethod,
    ...(context.signupSource === "quiz"
      ? { quiz_version: QUIZ_FLOW_VERSION, completion_type: context.completionType }
      : { mission_id: context.missionId, heart_location: context.heartLocation }),
  });
}

// `email_missions.sent` (feature_usage) : envoi par email d'une sélection de missions. `entryPage` distingue
// l'envoi depuis les résultats du quiz de celui depuis une landing.
export function trackEmailMissionsSent(params: { hasAlertOptIn: boolean; entryPage: EmailMissionsEntryPage }): void {
  track("email_missions.sent", { has_alert_opt_in: params.hasAlertOptIn, entry_page: params.entryPage });
}

// `email_mission_detail.sent` (feature_usage) : envoi par email d'une seule mission (modale détail).
export function trackEmailMissionDetailSent(params: { missionId: string; publisherId: string; entrySource: EmailMissionDetailEntrySource; hasAlertOptIn: boolean }): void {
  track("email_mission_detail.sent", {
    mission_id: params.missionId,
    publisher_id: params.publisherId,
    entry_source: params.entrySource,
    has_alert_opt_in: params.hasAlertOptIn,
  });
}

// ============================================================================
// beta_banner.clicked
// ============================================================================

// `beta_banner.clicked` (feature_usage) : clic sur le lien de feedback du bandeau (quiz ou résultats).
// `source` reprend la valeur du champ caché Tally.
export function trackBetaBannerClicked(source: BetaBannerSource): void {
  track("beta_banner.clicked", { source });
}
