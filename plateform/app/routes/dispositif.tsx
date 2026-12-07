import { data, Link, useLoaderData } from "react-router";

import CmsBlocks from "~/components/cms";
import { PICTOGRAMS } from "~/components/cms/pictograms";
import { useCmsBlocksContext } from "~/components/cms/use-cms-blocks-context";
import TableOfContents from "~/components/dispositifs/table-of-contents";
import Breadcrumb from "~/components/ui/breadcrumb";
import Carousel from "~/components/ui/carousel";
import { loadCmsBlocksData } from "~/services/cms-blocks.server";
import { getCmsDispositif, getCmsDispositifList, isCmsPreview } from "~/services/cms.server";
import { dispositifPath } from "~/utils/dispositifs";
import { pageMeta } from "~/utils/seo";

import type { Route } from "./+types/dispositif";

const CONTENT_ID = "dispositif-contenu";

// Page d'un dispositif pilotée par le CMS (/dispositifs/<slug>) : hero et chiffres clés (champs du dispositif), sommaire et blocs, puis les autres dispositifs.
export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Dispositif introuvable" }];
  const { dispositif, preview } = loaderData;
  return pageMeta(location, {
    title: dispositif.seoTitle ?? dispositif.title,
    description: dispositif.seoDescription ?? dispositif.chapeau,
    ogTitle: dispositif.ogTitle ?? undefined,
    ogDescription: dispositif.ogDescription ?? undefined,
    robots: preview || dispositif.noindex ? "noindex, follow" : undefined,
  });
}

// Sans cet export, React Router n'envoie pas les en-têtes du loader (no-store, noindex de la preview) dans la réponse HTML.
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const preview = isCmsPreview(new URL(request.url).searchParams);
  const dispositif = await getCmsDispositif(params.slug, { draft: preview });
  if (!dispositif) throw data("Dispositif introuvable", { status: 404 });

  // « Découvre aussi » : panne du CMS, section omise plutôt qu'une page en erreur.
  const [blocksData, others] = await Promise.all([loadCmsBlocksData(dispositif.blocks, request), getCmsDispositifList().catch(() => [])]);

  const result = { dispositif, preview, others: others.filter((other) => other.slug !== dispositif.slug), ...blocksData };
  // Preview : brouillon privé, jamais mis en cache ni indexé ; sans référent, pour ne pas transmettre le secret de l'URL.
  return preview ? data(result, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } }) : result;
}

export default function Dispositif() {
  const { dispositif, others, missionsByBlock, missionDetailsByBlock, browsersByBlock } = useLoaderData<typeof loader>();
  // « service-civique » → landing_dispositif_service_civique.
  const context = useCmsBlocksContext(`dispositif_${dispositif.slug.replaceAll("-", "_")}`, dispositif, { missionsByBlock, missionDetailsByBlock, browsersByBlock });
  const { heroImage, keyFigures } = dispositif;
  const heroImageMobile = dispositif.heroImageMobile ?? heroImage;

  return (
    <main id="contenu" tabIndex={-1}>
      {/* Sous le desktop, l'image du hero est collée en bas du bandeau (mobile : sous le texte ; tablette : à droite). */}
      <header className={`flow-root bg-brown-cafe-creme-975 ${heroImage ? "lg:pb-12" : "pb-8 md:pb-12"}`}>
        <div className="fr-container md:flex md:items-end md:gap-8 lg:items-center lg:gap-12">
          <div className={`md:flex-1 lg:max-w-200 ${heroImage ? "pb-8 md:pb-12 lg:pb-0" : ""}`}>
            <Breadcrumb items={[{ label: "Accueil", to: "/" }, { label: "Les dispositifs", to: "/dispositifs" }, { label: dispositif.name }]} />
            <h1 className="fr-mb-2w">{dispositif.title}</h1>
            <p className="fr-text--lead fr-mb-0">{dispositif.chapeau}</p>
          </div>
          {heroImage && (
            <img
              src={heroImage.url}
              alt=""
              width={heroImage.width ?? undefined}
              height={heroImage.height ?? undefined}
              className="hidden h-auto w-1/2 max-w-116 md:block lg:w-full"
            />
          )}
          {heroImageMobile && (
            <img
              src={heroImageMobile.url}
              alt=""
              width={heroImageMobile.width ?? undefined}
              height={heroImageMobile.height ?? undefined}
              className="mx-auto block h-auto w-full max-w-116 md:hidden"
            />
          )}
        </div>
      </header>

      {keyFigures.length > 0 && (
        <div className="fr-container pt-2 md:pt-15">
          {/* Carrousel sur mobile, grille de 3 à partir de la tablette. */}
          <Carousel
            label="Chiffres clés"
            previousLabel="Chiffres clés précédents"
            nextLabel="Chiffres clés suivants"
            listClassName="md:grid md:grid-cols-3 md:gap-4! md:mx-0! md:px-0! md:py-0!"
            itemClassName="w-70.5 md:w-auto"
          >
            {keyFigures.map((figure) => (
              <div key={figure.value} className="flex h-full flex-col items-start gap-1 border border-border-default-grey px-5 py-4">
                <span className="flex size-9 items-center justify-center rounded-full bg-blue-ecume-975">
                  <img src={PICTOGRAMS[figure.icon]} alt="" className="size-6" />
                </span>
                <p className="fr-h6 mb-0!">{figure.value}</p>
                {figure.detail && <p className="fr-text--xs mb-0! text-mention-grey">{figure.detail}</p>}
              </div>
            ))}
          </Carousel>
        </div>
      )}

      <div className="fr-container py-8 md:py-14 lg:grid lg:grid-cols-[15rem_1fr] lg:items-start lg:gap-16">
        <TableOfContents key={dispositif.slug} contentId={CONTENT_ID} className="mb-8 lg:sticky lg:top-4 lg:mb-0" />
        {/* Les blocs portent leur propre `fr-container` centré : dans la colonne, ils en prennent toute la largeur.
            Espacement serré entre les blocs d'une même section ; une nouvelle section (bloc qui s'ouvre sur un h2) prend plus d'air. */}
        <div
          id={CONTENT_ID}
          className="flex min-w-0 flex-col gap-6 md:gap-8 [&_.fr-container]:max-w-none! [&_.fr-container]:px-0! [&>section>:last-child]:mb-0! [&>section:not(:first-child):has(>h2:first-child)]:mt-6 md:[&>section:not(:first-child):has(>h2:first-child)]:mt-7"
        >
          <CmsBlocks blocks={dispositif.blocks} context={context} />
        </div>
      </div>

      {others.length > 0 && (
        <section className="fr-container pb-8 md:pb-12" aria-labelledby="dispositif-others-title">
          <h2 id="dispositif-others-title" className="fr-h4">
            Découvre aussi
          </h2>
          <ul className="fr-raw-list grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {others.map((other) => (
              <li key={other.slug} className="fr-enlarge-link flex items-start gap-4 border border-border-default-grey p-4">
                {other.logo && <img src={other.logo.url} alt="" className="size-15 shrink-0 object-contain" loading="lazy" />}
                <div>
                  <h3 className="fr-text--md fr-mb-0 font-bold">
                    <Link to={dispositifPath(other.slug)} className="bg-none text-title-grey">
                      {other.name}
                    </Link>
                  </h3>
                  <p className="fr-text--sm fr-mb-1v line-clamp-2 text-mention-grey">{other.cardDescription}</p>
                  <p className="fr-text--sm fr-mb-0 font-bold text-blue-france-sun" aria-hidden="true">
                    Voir ›
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="bg-blue-france-925 py-12 text-center md:py-20" aria-labelledby="dispositif-cta-title">
        <div className="fr-container">
          <h2 id="dispositif-cta-title" className="fr-h3">
            Pas sûr que ce soit le bon dispositif pour toi ?
          </h2>
          <p className="fr-text--lg">Réponds à quelques questions et on te recommande des missions.</p>
          {/* Vrai lien (navigation sans JavaScript) : `onStartQuiz` réinitialise le quiz et trace le clic. */}
          <Link
            to="/quiz/age"
            onClick={(event) => {
              event.preventDefault();
              context.onStartQuiz("bottom_cta");
            }}
            className="fr-btn fr-btn--secondary fr-btn--lg w-full! justify-center md:w-auto!"
          >
            {context.ctaLabel ?? "Trouver ma mission"}
          </Link>
        </div>
      </section>
    </main>
  );
}
