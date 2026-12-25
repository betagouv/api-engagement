import { data, redirect, useLoaderData } from "react-router";

import CmsBlocks from "~/components/cms";
import { useCmsBlocksContext } from "~/components/cms/use-cms-blocks-context";
import { loadCmsBlocksData } from "~/services/cms-blocks.server";
import { canonicalCmsPath, getCmsPage, getCmsRedirect, isCmsPreview } from "~/services/cms.server";
import { pageMeta } from "~/utils/seo";

import type { Route } from "./+types/cms-page";

// Pages (landings, pages éditoriales) pilotées par le CMS, servies à la racine du site (route splat, slug avec « / » possible).
export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Page introuvable" }];
  return pageMeta(location, {
    title: loaderData.page.seoTitle,
    description: loaderData.page.seoDescription ?? undefined,
    ogTitle: loaderData.page.ogTitle ?? undefined,
    ogDescription: loaderData.page.ogDescription ?? undefined,
    robots: loaderData.preview || loaderData.page.noindex ? "noindex, follow" : undefined,
    canonical: loaderData.page.canonicalUrl,
  });
}

// Sans cet export, React Router n'envoie pas les en-têtes du loader (no-store, noindex de la preview) dans la réponse HTML.
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { pathname, search } = new URL(request.url);
  // Ancienne adresse /pages/<slug> et slash final : une seule URL par page.
  const canonical = canonicalCmsPath(pathname);
  if (canonical !== pathname) throw redirect(canonical + search, 301);

  const preview = isCmsPreview(new URL(request.url).searchParams);
  const page = await getCmsPage(params["*"] ?? "", { draft: preview });
  if (!page) {
    // Ancien slug d'une page renommée : 301 vers le slug courant (pas en preview, où l'on veut voir la situation réelle).
    const target = preview ? null : await getCmsRedirect(params["*"] ?? "");
    // max-age borné : un 301 sans durée est gardé indéfiniment par les navigateurs, et un slug repris (A→B→A) ferait boucler les visiteurs qui l'ont suivi.
    if (target) throw redirect(`/${target}${search}`, { status: 301, headers: { "Cache-Control": "public, max-age=3600" } });
    throw data("Page introuvable", { status: 404 });
  }

  const blocksData = await loadCmsBlocksData(page.blocks, request);

  const result = { page, preview, ...blocksData };
  // Preview : brouillon privé, jamais mis en cache (navigateur, CDN) ni indexé ; sans référent, pour que le secret de l'URL ne
  // soit pas transmis à la page suivante (document.referrer, Sentry).
  return preview ? data(result, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } }) : result;
}

export default function CmsLanding() {
  const { page, missionsByBlock, missionDetailsByBlock, browsersByBlock } = useLoaderData<typeof loader>();
  const blocksData = { missionsByBlock, missionDetailsByBlock, browsersByBlock };
  // « chacun-pour-tous » → landing_chacun_pour_tous : évènements de la landing historique.
  const context = useCmsBlocksContext(page.slug.replaceAll(/[-/]/g, "_"), page, blocksData);

  // Un hero ou une fiche mission affichée porte déjà le h1 ; sinon, le titre de la page en tient lieu.
  const hasHero = page.blocks.some((block, index) => block.__component === "blocks.hero" || blocksData.missionDetailsByBlock[index]);

  return (
    <main id="contenu" tabIndex={-1} className="flex flex-col gap-12! md:gap-15!">
      {!hasHero && (
        <div className="fr-container max-w-3xl pt-8 md:pt-16">
          <h1 className="mb-0!">{page.title}</h1>
        </div>
      )}
      <CmsBlocks blocks={page.blocks} context={context} />
    </main>
  );
}
