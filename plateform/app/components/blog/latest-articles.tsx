import { Link } from "react-router";

import Carousel from "~/components/ui/carousel";
import Highlight from "~/components/ui/highlight";
import type { CmsArticleCard } from "~/services/cms.server";
import ArticleCard from "./article-card";
import { useVideoModal } from "./use-video-modal";

// Bas de page d'un article : les derniers articles publiés. Textes en dur (non administrables). Rien à afficher : section omise.
export default function LatestArticles({ articles }: { articles: CmsArticleCard[] }) {
  const { open, modal } = useVideoModal();
  if (articles.length === 0) return null;
  return (
    <section className="bg-brown-cafe-creme-975 py-10 md:py-16" aria-labelledby="latest-articles-title">
      <div className="fr-container">
        <h2 id="latest-articles-title" className="fr-h2 text-center">
          Toute l'actualité de l'<Highlight className="bg-green-emeraude-925">engagement</Highlight> en France
        </h2>
        <p className="fr-text--lg text-center">Restez informé de l'actualité de celles et ceux qui font vivre l'engagement en France</p>
        <Carousel
          label="Derniers articles"
          previousLabel="Voir les articles précédents"
          nextLabel="Voir les articles suivants"
          itemClassName="w-[80vw] max-w-84 md:w-84"
          action={
            <Link to="/actualites" className="fr-btn fr-btn--secondary w-full! justify-center md:w-auto!">
              Toutes les actualités de l'engagement
            </Link>
          }
        >
          {articles.map((article) => (
            <ArticleCard key={article.slug} article={article} headingLevel={3} onOpenVideo={open} />
          ))}
        </Carousel>
      </div>
      {modal}
    </section>
  );
}
