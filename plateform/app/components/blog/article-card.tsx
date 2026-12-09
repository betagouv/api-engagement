import { Link } from "react-router";

import type { CmsArticleCard } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";

// Carte d'article DSFR (cover décorative, `alt` vide) : un seul lien, sur le titre (`fr-enlarge-link` rend toute la carte cliquable). « Lire l'article » est décoratif :
// un second lien au nom ambigu serait un défaut RGAA 6.1.
// Hauteurs réservées (maquette) : zone des tags 32 px, titre 3 lignes (72 caractères max à 24 px), description 5 lignes (150 caractères max).
// Titre et description sont tronqués au-delà : toutes les cartes d'une rangée restent alignées quelle que soit la longueur des textes.
// Les classes `fr-card__*` ne peuvent pas être ciblées par une variante Tailwind (`__` y est lu comme des espaces) : les styles sont posés sur chaque élément.
export default function ArticleCard({ article, headingLevel }: { article: CmsArticleCard; headingLevel: 2 | 3 }) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="fr-card fr-enlarge-link h-full [&_.fr-responsive-img]:aspect-auto! [&_.fr-responsive-img]:h-[155px]!">
      <div className="fr-card__body">
        <div className="fr-card__content p-6!">
          <div className="fr-card__start m-0! h-8! shrink-0! overflow-hidden!">
            {article.tags.length > 0 && (
              <ul className="fr-tags-group m-0! gap-2 [&_li]:flex [&_li]:p-0!">
                {article.tags.map((tag) => (
                  <li key={tag.slug}>
                    <p className="fr-tag m-0!">{tag.name}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Heading className="fr-card__title m-0! mt-4! h-24! shrink-0! overflow-hidden! text-2xl! leading-8!">
            <Link className="fr-card__link line-clamp-3 after:hidden!" to={articlePath(article.slug)}>
              {article.title}
            </Link>
          </Heading>
          <p className="fr-card__desc m-0! mt-4! h-30! shrink-0! overflow-hidden!">
            <span className="line-clamp-5">{article.chapeau}</span>
          </p>
          <div className="fr-card__end m-0! mt-4! shrink-0! pt-2!">
            <p className="fr-card__detail fr-icon-arrow-right-line" aria-hidden="true">
              Lire l'article
            </p>
          </div>
        </div>
      </div>
      <div className="fr-card__header">
        <div className="fr-card__img">
          <img className="fr-responsive-img" src={article.cover.url} alt="" loading="lazy" />
        </div>
      </div>
    </div>
  );
}
