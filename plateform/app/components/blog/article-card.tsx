import { Link } from "react-router";

import type { CmsArticleCard } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";

// Carte d'article DSFR : un seul lien, sur le titre (`fr-enlarge-link` rend toute la carte cliquable). « Lire l'article » est décoratif :
// un second lien au nom ambigu serait un défaut RGAA 6.1.
export default function ArticleCard({ article, headingLevel }: { article: CmsArticleCard; headingLevel: 2 | 3 }) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="fr-card fr-enlarge-link h-full">
      <div className="fr-card__body">
        <div className="fr-card__content">
          {article.tags.length > 0 && (
            <div className="fr-card__start">
              <ul className="fr-tags-group">
                {article.tags.map((tag) => (
                  <li key={tag.slug}>
                    <p className="fr-tag">{tag.name}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Heading className="fr-card__title">
            <Link className="fr-card__link after:hidden!" to={articlePath(article.slug)}>
              {article.title}
            </Link>
          </Heading>
          <p className="fr-card__desc">
            <span className="line-clamp-4">{article.chapeau}</span>
          </p>
          <div className="fr-card__end">
            <p className="fr-card__detail fr-icon-arrow-right-line" aria-hidden="true">
              Lire l'article
            </p>
          </div>
        </div>
      </div>
      <div className="fr-card__header">
        <div className="fr-card__img">
          <img className="fr-responsive-img" src={article.cover.url} alt={article.cover.alternativeText ?? ""} loading="lazy" />
        </div>
      </div>
    </div>
  );
}
