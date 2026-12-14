import { data, useLoaderData } from "react-router";

import LatestArticles from "~/components/blog/latest-articles";
import ShareButton from "~/components/blog/share-button";
import CmsBlocks from "~/components/cms";
import { useCmsBlocksContext } from "~/components/cms/use-cms-blocks-context";
import Newsletter from "~/components/layout/newsletter";
import Breadcrumb from "~/components/ui/breadcrumb";
import ContentWithSummary from "~/components/ui/content-with-summary";
import { loadCmsBlocksData } from "~/services/cms-blocks.server";
import { getCmsArticle, getCmsLatestArticles, isCmsPreview } from "~/services/cms.server";
import { formatArticleDate } from "~/utils/blog";
import { pageMeta, SITE_URL } from "~/utils/seo";

import type { Route } from "./+types/blog-article";

const CONTENT_ID = "article-contenu";

// Article de blog piloté par le CMS (/actualites/<slug>). Le titre est l'unique h1 : les articles n'ont pas de bloc hero.
// La cover ne sert qu'aux cartes : une image dans l'article se pose avec un bloc.
export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Article introuvable" }];
  const { article, preview } = loaderData;
  const noindex = preview || article.noindex;
  return [
    ...pageMeta(location, {
      title: article.seoTitle ?? article.title,
      description: article.seoDescription ?? article.chapeau,
      ogTitle: article.ogTitle ?? undefined,
      ogDescription: article.ogDescription ?? undefined,
      robots: noindex ? "noindex, follow" : undefined,
    }),
    ...(noindex
      ? []
      : [
          {
            "script:ld+json": {
              "@context": "https://schema.org",
              "@type": "BlogPosting",
              headline: article.title,
              description: article.chapeau,
              image: article.cover?.url,
              datePublished: article.publicationDate,
              dateModified: article.updatedAt,
              mainEntityOfPage: `${SITE_URL}${location.pathname}`,
            },
          },
        ]),
  ];
}

// Sans cet export, React Router n'envoie pas les en-têtes du loader (no-store, noindex de la preview) dans la réponse HTML.
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const preview = isCmsPreview(new URL(request.url).searchParams);
  const article = await getCmsArticle(params.slug, { draft: preview });
  if (!article) throw data("Article introuvable", { status: 404 });

  const [blocksData, latest] = await Promise.all([loadCmsBlocksData(article.blocks, request), getCmsLatestArticles(article.slug)]);

  const result = { article, preview, latest, ...blocksData };
  // Preview : brouillon privé, jamais mis en cache ni indexé ; sans référent, pour ne pas transmettre le secret de l'URL.
  return preview ? data(result, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } }) : result;
}

export default function BlogArticle() {
  const { article, latest, missionsByBlock, missionDetailsByBlock, browsersByBlock } = useLoaderData<typeof loader>();
  // « mon-article » → landing_blog_mon_article.
  const context = useCmsBlocksContext(`blog_${article.slug.replaceAll("-", "_")}`, article, { missionsByBlock, missionDetailsByBlock, browsersByBlock });

  return (
    <main id="contenu" tabIndex={-1}>
      <header className="flow-root bg-brown-cafe-creme-975 pb-8 md:pb-12">
        <div className="fr-container">
          <Breadcrumb items={[{ label: "Accueil", to: "/" }, { label: "Les articles", to: "/actualites" }, { label: article.title }]} />
          {article.tags.length > 0 && (
            <ul className="fr-tags-group fr-mb-2w">
              {article.tags.map((tag) => (
                <li key={tag.slug}>
                  <p className="fr-tag fr-tag--sm">{tag.name}</p>
                </li>
              ))}
            </ul>
          )}
          <h1 className="fr-mb-2w">{article.title}</h1>
          <p className="fr-text--lead fr-mb-0">{article.chapeau}</p>
        </div>
      </header>

      <ContentWithSummary
        contentId={CONTENT_ID}
        summaryKey={article.slug}
        // Texte courant des articles en 18 px (maquette).
        contentClassName="[&_section>p]:text-lg! [&_section>p]:leading-7! [&_section_li]:text-lg! [&_section_li]:leading-7!"
        footer={
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border-default-grey pt-8">
            <ShareButton title={article.title} />
            <p className="fr-text--sm fr-mb-0">
              Mis à jour le <time dateTime={article.updatedAt}>{formatArticleDate(article.updatedAt)}</time>
            </p>
          </div>
        }
      >
        <CmsBlocks blocks={article.blocks} context={context} />
      </ContentWithSummary>

      {/* Sections pleine largeur. */}
      <div>
        <LatestArticles articles={latest} />
        <Newsletter signupSource="cms_blog_article" newsletterLists={article.listesNewsletter ?? undefined} />
      </div>
    </main>
  );
}
