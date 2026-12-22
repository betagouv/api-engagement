import { data, useLoaderData } from "react-router";

import LatestArticles from "~/components/blog/latest-articles";
import ShareButton from "~/components/blog/share-button";
import VideoPlayer from "~/components/blog/video-player";
import CmsBlocks from "~/components/cms";
import { useCmsBlocksContext } from "~/components/cms/use-cms-blocks-context";
import Newsletter from "~/components/layout/newsletter";
import Breadcrumb from "~/components/ui/breadcrumb";
import ContentWithSummary from "~/components/ui/content-with-summary";
import { loadCmsBlocksData } from "~/services/cms-blocks.server";
import { getCmsArticle, getCmsLatestArticles, getCmsVideoCaptions, isCmsPreview } from "~/services/cms.server";
import { formatArticleDate, skipVideoParamRevalidation } from "~/utils/blog";
import { pageMeta, SITE_URL } from "~/utils/seo";
import { isoDuration, parseVtt, transcriptBytes } from "~/utils/vtt";

import type { Route } from "./+types/blog-article";

const CONTENT_ID = "article-contenu";

// Article de blog ou vidéo piloté par le CMS (/actualites/<slug>). Le titre est l'unique h1 : les articles n'ont pas de bloc hero.
// La cover ne sert qu'aux cartes (et de poster pour une vidéo) : une image dans l'article se pose avec un bloc.
export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Article introuvable" }];
  const { article, preview } = loaderData;
  const noindex = preview || article.noindex;
  const video = article.kind === "video" ? article.video : null;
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
            "script:ld+json": video?.file
              ? {
                  "@context": "https://schema.org",
                  "@type": "VideoObject",
                  name: article.title,
                  description: article.chapeau,
                  thumbnailUrl: article.cover?.url,
                  uploadDate: article.publicationDate,
                  ...(video.durationSeconds ? { duration: isoDuration(video.durationSeconds) } : {}),
                  contentUrl: video.file.url,
                }
              : {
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

// Ouvrir la modale d'une vidéo des « derniers articles » (`?video=`) ne recharge pas la page.
export const shouldRevalidate = skipVideoParamRevalidation;

// Sans cet export, React Router n'envoie pas les en-têtes du loader (no-store, noindex de la preview) dans la réponse HTML.
export function headers({ loaderHeaders }: Route.HeadersArgs) {
  return loaderHeaders;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const preview = isCmsPreview(new URL(request.url).searchParams);
  const article = await getCmsArticle(params.slug, { draft: preview });
  if (!article) throw data("Article introuvable", { status: 404 });

  const captionsUrl = article.kind === "video" ? article.video?.captions?.url : undefined;
  const [blocksData, latest, captions] = await Promise.all([
    loadCmsBlocksData(article.blocks, request),
    getCmsLatestArticles(article.slug),
    captionsUrl ? getCmsVideoCaptions(captionsUrl) : null,
  ]);
  // Transcript : répliques du .vtt, et poids du TXT téléchargeable.
  const cues = captions ? parseVtt(captions) : [];
  const transcriptSize = cues.length > 0 ? transcriptBytes(article.title, cues) : 0;

  const result = { article, preview, latest, cues, transcriptSize, ...blocksData };
  // Preview : brouillon privé, jamais mis en cache ni indexé ; sans référent, pour ne pas transmettre le secret de l'URL.
  return preview ? data(result, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Referrer-Policy": "no-referrer" } }) : result;
}

export default function BlogArticle() {
  const { article, latest, cues, transcriptSize, missionsByBlock, missionDetailsByBlock, browsersByBlock } = useLoaderData<typeof loader>();
  // « mon-article » → landing_blog_mon_article.
  const context = useCmsBlocksContext(`blog_${article.slug.replaceAll("-", "_")}`, article, { missionsByBlock, missionDetailsByBlock, browsersByBlock });
  const video = article.kind === "video" ? article.video : null;

  // Partage et date de mise à jour, sous le contenu (ou sous le lecteur d'une vidéo sans bloc).
  const footer = (
    <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border-default-grey pt-8">
      <ShareButton title={article.title} />
      <p className="fr-text--sm fr-mb-0">
        Mis à jour le <time dateTime={article.updatedAt}>{formatArticleDate(article.updatedAt)}</time>
      </p>
    </div>
  );

  return (
    <main id="contenu" tabIndex={-1}>
      <header className="flow-root bg-brown-cafe-creme-975 pb-8 md:pb-12">
        <div className="fr-container">
          <Breadcrumb items={[{ label: "Accueil", to: "/" }, { label: "Les articles", to: "/actualites" }, { label: article.title }]} />
          {article.tags.length > 0 && (
            <ul className="fr-tags-group fr-mb-2w">
              {article.tags.map((tag) => (
                <li key={tag.slug}>
                  <p className="fr-tag">{tag.name}</p>
                </li>
              ))}
            </ul>
          )}
          <h1 className="fr-mb-2w">{article.title}</h1>
          <p className="fr-text--lead fr-mb-0">{article.chapeau}</p>
        </div>
      </header>

      {video?.file && (
        <div className="fr-container fr-my-6w">
          <VideoPlayer
            slug={article.slug}
            src={video.file.url}
            poster={article.cover?.url}
            durationSeconds={video.durationSeconds ?? 0}
            cues={cues}
            burnedInSubtitles={video.burnedInSubtitles}
            transcriptSize={transcriptSize}
          />
        </div>
      )}

      {article.blocks.length > 0 ? (
        <ContentWithSummary contentId={CONTENT_ID} summaryKey={article.slug} footer={footer}>
          <CmsBlocks blocks={article.blocks} context={context} />
        </ContentWithSummary>
      ) : (
        <div className="fr-container">{footer}</div>
      )}

      {/* Sections pleine largeur. */}
      <div>
        <LatestArticles articles={latest} />
        <Newsletter signupSource="cms_blog_article" newsletterLists={article.listesNewsletter ?? undefined} />
      </div>
    </main>
  );
}
