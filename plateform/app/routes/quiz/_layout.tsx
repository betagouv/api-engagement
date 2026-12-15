import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import QuizCompassSvg from "~/assets/svg/quiz-compass.svg";
import BetaBanner from "~/components/layout/beta-banner";
import ExitModal from "~/components/quiz/exit-modal";
import LoadingRecap from "~/components/quiz/loading-recap";
import QuizProgress from "~/components/quiz/progress";
import { QUIZ_FLOW, QUIZ_FLOW_REGISTRY, type StepDef, type StepId } from "~/config/quiz-flow";
import { useIsMobile } from "~/hooks/useIsMobile";
import { setCrispVisible } from "~/services/crisp";
import { invalidateInitialMatches } from "~/services/matching";
import { captureException } from "~/services/sentry";
import { trackQuizBackNavigated, trackQuizStepCompleted } from "~/services/tracking/events";
import { createUserScoring, updateUserScoring } from "~/services/user-scoring";
import { useQuizStore } from "~/stores/quiz";
import { evalCondition } from "~/utils/conditions";
import { buildPayload, refreshSteps } from "~/utils/quiz";
import { pageMeta } from "~/utils/seo";
import type { Route } from "./+types/_layout";

// Contexte partagé avec les steps enfants via `useOutletContext<QuizOutletContext>()`.
export type QuizOutletContext = {
  goNext: () => void;
  goBack: () => void;
  // Cible du bouton « Précédent » (step précédent, ou page d'origine au premier step) et son tracking.
  backHref: string;
  onBackNavigated: () => void;
  saveScoring: () => void;
  // Affiche l'écran de chargement des résultats (utilisé par la page email en fin de parcours).
  showLoadingRecap: () => void;
  // Step courant (pour le tracking des raccourcis depuis NextButton).
  currentStepId: StepId | null;
  currentStepIndex: number;
  totalSteps: number;
};

// Titre par step (RGAA 8.6) : les routes enfants n'exportent pas de meta(), celui-ci s'applique à toutes.
// Le flow actif est cherché en premier, puis les autres versions (leurs routes restent accessibles).
// Seule la page d'entrée du quiz est indexable (canonical vers elle-même, présente dans le sitemap) ; les steps suivants restent en noindex.
export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  if (location.pathname === QUIZ_FLOW[0].route) {
    return pageMeta(location, {
      title: "Trouver ma mission : le quiz | TrouveTaMission.gouv.fr",
      description: "En 9 questions sur tes envies, tes disponibilités et ton lieu de vie, le quiz te propose les missions d'engagement faites pour toi.",
    });
  }
  const step =
    QUIZ_FLOW.find((s) => s.route === location.pathname) ??
    Object.values(QUIZ_FLOW_REGISTRY)
      .flat()
      .find((s) => s.route === location.pathname);
  const title = step ? `${step.title} | Quiz Engagement | TrouveTaMission.gouv.fr` : "Quiz Engagement | TrouveTaMission.gouv.fr";
  return pageMeta(location, { title, robots: "noindex, follow" });
}

// Client-only : évite les mismatchs d'hydratation liés au store persisté en localStorage.
export async function clientLoader() {
  return null;
}

export function HydrateFallback() {
  return null;
}

export default function QuizLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { answers, quizAttemptId, backTo, setUserScoringId } = useQuizStore();
  const [steps, setSteps] = useState<StepDef[]>(QUIZ_FLOW.filter((s) => !s.condition || evalCondition(s.condition, answers)));
  const [loadingResultsPath, setLoadingResultsPath] = useState<string | null>(null);
  const [scoringError, setScoringError] = useState<string | null>(null);
  const currentStep = useMemo(() => steps.find((s) => s.route === location.pathname) ?? null, [location.pathname, steps]);
  const loadingResults = loadingResultsPath === location.pathname;
  const isEmailPage = location.pathname === "/quiz/email";
  // Promise en cours de save — partagée entre saveScoring() et goNext() pour éviter un double appel.
  const scoringPromiseRef = useRef<Promise<boolean> | null>(null);
  const isMobile = useIsMobile();

  const currentIndex = currentStep ? steps.findIndex((s) => s.id === currentStep.id) : -1;
  // Hors flow (page email du rollback q3), « Précédent » ramène au dernier step du parcours.
  const backHref = currentIndex > 0 ? steps[currentIndex - 1].route : currentIndex < 0 && isEmailPage ? steps[steps.length - 1].route : (backTo ?? "/");

  // Mobile : la bulle Crisp gêne la lecture et les réponses pendant le quiz, on la masque jusqu'à la sortie du parcours.
  useEffect(() => {
    if (!isMobile) return;
    setCrispVisible(false);
    return () => setCrispVisible(true);
  }, [isMobile]);

  // Guard : si la condition du step courant n'est pas remplie (ex: accès direct à /quiz/handicap
  // sans réponse à /quiz/age), on redirige vers le premier step visible.
  // Déclenché sur changement d'URL uniquement — pas à chaque réponse — pour éviter les boucles.
  useEffect(() => {
    if (!currentStep) return;
    if (currentStep.condition && !evalCondition(currentStep.condition, answers)) {
      const firstVisible = QUIZ_FLOW.find((s) => !s.condition || evalCondition(s.condition, answers));
      navigate(firstVisible?.route ?? QUIZ_FLOW[0].route, { replace: true });
    }
  }, [location.pathname, currentStep]);

  const doSaveScoring = async (): Promise<boolean> => {
    const freshAnswers = useQuizStore.getState().answers;
    const freshUserScoringId = useQuizStore.getState().userScoringId;
    const freshDistinctId = useQuizStore.getState().distinctId;
    const payload = buildPayload(freshAnswers);

    if (payload.answers.length === 0) {
      return true;
    }

    try {
      if (!freshUserScoringId) {
        const id = await createUserScoring({ ...payload, distinctId: freshDistinctId });
        setUserScoringId(id);
        return true;
      }

      await updateUserScoring(freshUserScoringId, { ...payload, distinctId: freshDistinctId });
      invalidateInitialMatches(freshUserScoringId);
      return true;
    } catch (err) {
      console.error("[quiz] saveCurrentScoring failed", err);
      captureException(err, {
        action: "saveScoring",
        currentStepId: currentStep?.id,
        hasUserScoringId: Boolean(freshUserScoringId),
      });
      return false;
    }
  };

  // Lance le save si pas déjà en cours, ou joint la promise existante.
  // Appelé par les steps dès que la réponse est validée (avant ou pendant la transition).
  const saveScoring = () => {
    if (!scoringPromiseRef.current) {
      scoringPromiseRef.current = doSaveScoring().then((ok) => {
        if (!ok) scoringPromiseRef.current = null;
        return ok;
      });
    }
    return scoringPromiseRef.current;
  };

  // Réinitialise le save et interrompt l'écran de préchargement à chaque changement de route.
  // Le pathname mémorisé garantit que l'Outlet précédent est rendu dès un retour navigateur,
  // avant même l'exécution de cet effet et le nettoyage de la promesse par LoadingRecap.
  useEffect(() => {
    scoringPromiseRef.current = null;
    setLoadingResultsPath(null);
  }, [location.pathname]);

  const goNext = async () => {
    if (!currentStep) return;
    setScoringError(null);
    const freshAnswers = useQuizStore.getState().answers;
    const scoringSaved = await saveScoring();

    if (!scoringSaved) {
      setScoringError("Impossible d'enregistrer tes réponses. Réessaie dans quelques instants.");
      return;
    }

    // `steps` et `currentIndex` reflètent la séquence visible telle que vue par l'utilisateur.
    trackQuizStepCompleted({ stepName: currentStep.id, answers: freshAnswers, stepIndex: currentIndex + 1, totalVisibleSteps: steps.length });

    const { next, steps: nextSteps } = refreshSteps(QUIZ_FLOW, currentStep.id, freshAnswers);
    setSteps(nextSteps);
    // `!next` : parcours sans step email (q3, rollback) ; le quiz se termine alors sur son dernier step.
    // `quiz.completed` part à la sortie de l'étape email (cf. routes/quiz/email.tsx).
    if (currentStep.completes || !next) {
      navigate(next?.route ?? "/quiz/email", { state: { completionType: "full" } });
    } else {
      navigate(next.route);
    }
  };

  const handleLoadingComplete = useCallback(() => {
    const id = useQuizStore.getState().userScoringId;
    navigate(id ? `/results/${id}` : "/");
  }, [navigate]);

  const goBack = () => {
    if (!currentStep) return;
    const freshAnswers = useQuizStore.getState().answers;
    const { prev, steps } = refreshSteps(QUIZ_FLOW, currentStep.id, freshAnswers);
    setSteps(steps);
    navigate(prev ? prev.route : QUIZ_FLOW[0].route, { replace: true });
  };

  // quiz.back_navigated : clic sur le bouton « Précédent » (BackButton, à côté de « Continuer »).
  const handleBackNavigated = () => {
    if (currentStep) trackQuizBackNavigated({ fromStepName: currentStep.id, fromStepIndex: currentIndex + 1 });
  };

  return (
    <div className="flex min-h-svh flex-1 flex-col">
      {/* Bandeau de feedback, réservé aux étapes du quiz. */}
      {!loadingResults && <BetaBanner source="quiz" session={quizAttemptId} />}
      <main id="contenu" tabIndex={-1} className="relative flex flex-1 flex-col pt-6">
        {/* Bouton de sortie (desktop) : en haut de la zone de contenu, sur la ligne de l'indicateur d'étapes. */}
        <ExitModal className="fr-icon-close-line text-blue-france-sun! absolute top-4 right-4 p-2 z-10 hidden lg:block" />
        <div className="fr-container relative z-1 flex flex-1 flex-col gap-8">
          {!loadingResults && (
            <div>
              {currentIndex === 0 && <h1 className="fr-text--md fr-mb-1w">Trouve ta mission en 9 questions</h1>}
              <QuizProgress step={isEmailPage && currentIndex < 0 ? steps.length : currentIndex + 1} stepCount={steps.length} nextLabel={steps[currentIndex + 1]?.label} />
            </div>
          )}
          {scoringError && !loadingResults && (
            <div className="fr-alert fr-alert--error" role="alert">
              <p>{scoringError}</p>
            </div>
          )}
          {loadingResults ? (
            <LoadingRecap onComplete={handleLoadingComplete} />
          ) : (
            // `goNext` / `goBack` / `saveScoring` exposés aux routes enfants via Outlet context.
            <Outlet
              context={
                {
                  goNext,
                  goBack,
                  saveScoring,
                  backHref,
                  onBackNavigated: handleBackNavigated,
                  showLoadingRecap: () => setLoadingResultsPath(location.pathname),
                  currentStepId: currentStep?.id ?? null,
                  currentStepIndex: currentIndex + 1,
                  totalSteps: steps.length,
                } satisfies QuizOutletContext
              }
            />
          )}
        </div>
        {/* Illustration décorative, toujours sous le contenu et collée au footer. En desktop, elle remonte à hauteur
            des boutons (marge négative), à droite, sans jamais passer au-dessus des réponses. */}
        <img src={QuizCompassSvg} alt="" className="pointer-events-none w-full max-w-[480px] self-end md:-mt-40" />
      </main>
    </div>
  );
}
