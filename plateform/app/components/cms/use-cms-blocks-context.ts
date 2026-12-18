import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";

import type { CmsBlocksContext } from "~/components/cms";
import { LOCATION_LABEL_PARAM, type Location } from "~/components/landings/location-filter";
import { browseMissions as browseMissionsFromClient } from "~/services/mission-browse";
import { registerLandingOrigin } from "~/services/tracking";
import { trackCtaClicked, trackPageViewed } from "~/services/tracking/events";
import type { CtaSection, LandingCta, LandingName, MissionDetailNavState, QuizEntrySection } from "~/services/tracking/types";
import { useQuizStore } from "~/stores/quiz";
import type { CmsBlock } from "~/types/cms";
import { resolveCmsButton, type CmsCustomButton } from "~/utils/cms-missions";
import { getActiveFilters, getLandingMissionsConfig } from "~/utils/landing-missions";
import { buildMissionBrowseHref } from "~/utils/mission";

const MISSIONS_CTA = { to: "/quiz/age", label: "Trouver ma mission" };

type Content = { ctaLabel: string | null; listesNewsletter?: CmsBlocksContext["newsletterLists"] | null; blocks: CmsBlock[] };
type Data = Pick<CmsBlocksContext, "missionsByBlock" | "missionDetailsByBlock" | "browsersByBlock">;

// Contexte des blocs d'un contenu du CMS (page ou article) : tracking de la vue, CTA vers le quiz et les missions, recherche par adresse.
// `origin` identifie le contenu dans le tracking (« chacun_pour_tous » → landing_chacun_pour_tous).
export function useCmsBlocksContext(origin: string, content: Content, data: Data): CmsBlocksContext {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const reset = useQuizStore((s) => s.reset);
  // Dernier contenu tracé : le composant est réutilisé d'une page du CMS à l'autre, un booléen ignorerait la suivante.
  const trackedOrigin = useRef<string | null>(null);
  const landing: LandingName = `landing_${origin}`;

  useEffect(() => {
    if (trackedOrigin.current === origin) return;
    trackedOrigin.current = origin;
    registerLandingOrigin(origin);
    // Filtres de la liste de missions déjà cochés à l'arrivée (URL partagée) ; ceux cochés ensuite relèvent de missions_filter.applied.
    const browserBlock = content.blocks.find((block) => block.__component === "blocks.missions-browser");
    const activeFilters =
      browserBlock?.__component === "blocks.missions-browser" ? getActiveFilters(new URLSearchParams(search), getLandingMissionsConfig(browserBlock).filters) : undefined;
    trackPageViewed({ pageName: landing, activeFilters, filtersPreselected: activeFilters ? activeFilters.length > 0 : undefined });
  }, [origin, landing]);

  const onStartQuiz = (section: QuizEntrySection) => {
    // reset() regénère quiz_attempt_id : on réinitialise avant de tracer, pour rattacher cta.clicked au nouveau funnel.
    reset(pathname);
    trackCtaClicked({ pageName: landing, ctaSection: section, ctaLabel: content.ctaLabel ?? "Trouve ta mission", ctaDestination: "quiz", destinationPath: "/quiz/age" });
    navigate("/quiz/age", { state: { entrySource: `${landing}_cta`, entrySection: section } });
  };

  // Recherche par adresse du hero (ex. « Trouve ta caserne ») : la mission du dispositif la plus proche, ouverte sur
  // l'adresse retenue par l'API ; sinon les missions du département.
  const onLocationSearch = async (dispositif: string, { departmentCode, label, lat, lon }: Location) => {
    const { data: missions } = await browseMissionsFromClient({ dispositif: [dispositif], lat, lon, pageSize: 1 });
    const [mission] = missions;
    if (mission) {
      navigate(buildMissionBrowseHref(mission), { state: { entrySource: landing, backTo: pathname } satisfies MissionDetailNavState });
      return;
    }
    const params = new URLSearchParams({ departmentCode, [LOCATION_LABEL_PARAM]: label, lat: String(lat), lon: String(lon) });
    navigate(`/missions?${params}`);
  };

  // `custom` : bouton défini sur le bloc, à la place de celui vers le quiz.
  const missionsCta = (section: CtaSection, custom?: CmsCustomButton): LandingCta => {
    const { to, label } = resolveCmsButton(custom, { ...MISSIONS_CTA, label: content.ctaLabel ?? MISSIONS_CTA.label });
    return {
      to,
      label,
      onClick: () => trackCtaClicked({ pageName: landing, ctaSection: section, ctaLabel: label, ctaDestination: "missions_list", destinationPath: to }),
    };
  };

  return {
    landing,
    path: pathname,
    ...data,
    hasMissionsBrowser: content.blocks.some((block) => block.__component === "blocks.missions-browser"),
    ctaLabel: content.ctaLabel,
    newsletterLists: content.listesNewsletter ?? undefined,
    onStartQuiz,
    onLocationSearch,
    missionsCta,
  };
}
