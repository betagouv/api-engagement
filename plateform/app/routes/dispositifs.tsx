import { useEffect } from "react";
import { data, Link, useLoaderData, useLocation, useNavigate } from "react-router";

import DispositifCard from "~/components/dispositifs/dispositif-card";
import { PICTOGRAMS } from "~/components/cms/pictograms";
import Newsletter from "~/components/layout/newsletter";
import Breadcrumb from "~/components/ui/breadcrumb";
import { getCmsDispositifList, getCmsDispositifsPage, isCmsPreview } from "~/services/cms.server";
import { trackCtaClicked, trackPageViewed } from "~/services/tracking/events";
import { useQuizStore } from "~/stores/quiz";
import { pageMeta } from "~/utils/seo";

import type { Route } from "./+types/dispositifs";

const PAGE_NAME = "landing_dispositifs";

export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Page introuvable" }];
  const { page, preview } = loaderData;
  return pageMeta(location, {
    title: page.seoTitle ?? page.title,
    description: page.seoDescription ?? page.subtitle,
    ogTitle: page.ogTitle ?? undefined,
    ogDescription: page.ogDescription ?? undefined,
    robots: preview ? "noindex, follow" : undefined,
  });
}

// Sans cet export, React Router n'envoie pas les en-têtes du loader (no-store, noindex de la preview) dans la réponse HTML.
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request }: Route.LoaderArgs) {
  const preview = isCmsPreview(new URL(request.url).searchParams);
  const [page, dispositifs] = await Promise.all([getCmsDispositifsPage({ draft: preview }), getCmsDispositifList()]);
  // Textes pas encore publiés dans le CMS : pas de page.
  if (!page) throw data("Page introuvable", { status: 404 });

  const result = { page, preview, dispositifs };
  // Preview : brouillon privé, jamais mis en cache ni indexé ; sans référent, pour ne pas transmettre le secret de l'URL.
  return preview ? data(result, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } }) : result;
}

// Liste des dispositifs d'engagement (/dispositifs) : textes du CMS (Page Dispositifs), une carte par dispositif publié dans l'ordre choisi dans le CMS, puis la tuile vers le quiz.
export default function Dispositifs() {
  const { page, dispositifs } = useLoaderData<typeof loader>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reset = useQuizStore((s) => s.reset);

  useEffect(() => {
    trackPageViewed({ pageName: PAGE_NAME });
  }, []);

  const handleStartQuiz = () => {
    // reset() regénère quiz_attempt_id : on réinitialise avant de tracer, pour rattacher cta.clicked au nouveau funnel.
    reset(pathname);
    trackCtaClicked({ pageName: PAGE_NAME, ctaSection: "quiz_tile", ctaLabel: page.quizCtaLabel, ctaDestination: "quiz", destinationPath: "/quiz/age" });
    navigate("/quiz/age", { state: { entrySource: `${PAGE_NAME}_cta` } });
  };

  return (
    <main id="contenu" tabIndex={-1}>
      <header className="flow-root bg-brown-cafe-creme-975 pb-8 md:pb-12">
        <div className="fr-container">
          <Breadcrumb items={[{ label: "Accueil", to: "/" }, { label: "Les dispositifs" }]} />
          <h1 className="fr-mb-2w">{page.title}</h1>
          <p className="fr-text--lead fr-mb-0">{page.subtitle}</p>
        </div>
      </header>

      <div className="fr-container py-8 md:py-16">
        <ul className="fr-raw-list fr-grid-row fr-grid-row--gutters">
          {dispositifs.map((dispositif) => (
            <li key={dispositif.slug} className="fr-col-12 fr-col-md-6 fr-col-lg-4">
              <DispositifCard dispositif={dispositif} />
            </li>
          ))}
          <li className="fr-col-12 fr-col-md-6 fr-col-lg-4">
            <div className="flex h-full flex-col items-start gap-4 bg-blue-france-975 p-6 md:p-8">
              <img src={PICTOGRAMS.human_cooperation} alt="" className="size-20" />
              <h2 className="fr-h6 mb-0!">{page.quizTitle}</h2>
              <p className="mb-0!">{page.quizText}</p>
              {/* Vrai lien (navigation sans JavaScript) : `handleStartQuiz` réinitialise le quiz et trace le clic. */}
              <Link
                to="/quiz/age"
                onClick={(event) => {
                  event.preventDefault();
                  handleStartQuiz();
                }}
                className="fr-btn fr-btn--lg mt-auto!"
              >
                {page.quizCtaLabel}
              </Link>
            </div>
          </li>
        </ul>
      </div>

      <Newsletter
        title="Inscris-toi à la newsletter"
        subtitle="Chaque mois, des missions liées à l'actualité et un éclairage sur les différentes façons de s'engager."
        ctaText="Je m'inscris"
        hintText="1 e-mail par mois. Tu peux te désinscrire en un clic depuis chaque e-mail."
        signupSource="cms_dispositifs"
      />
    </main>
  );
}
