import { Link } from "react-router";

import type { CmsArticleCard } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";
import { formatTimestamp } from "~/utils/vtt";

// Carte d'article DSFR (cover décorative, `alt` vide) : un seul lien, sur le titre (`fr-enlarge-link` rend toute la carte cliquable). « Lire l'article » est décoratif :
// un second lien au nom ambigu serait un défaut RGAA 6.1.
// Hauteurs réservées (maquette) : zone des tags 32 px, titre 3 lignes (72 caractères max à 24 px), description 5 lignes (150 caractères max).
// Titre et description sont tronqués au-delà : toutes les cartes d'une rangée restent alignées quelle que soit la longueur des textes.
// Les classes `fr-card__*` ne peuvent pas être ciblées par une variante Tailwind (`__` y est lu comme des espaces) : les styles sont posés sur chaque élément.
// Une vidéo (`kind = video`) porte un badge avec sa durée et une icône de lecture sur sa vignette. Avec `onOpenVideo`, un clic simple ouvre la modale ;
// sans JavaScript, ou clic avec une touche modificatrice (nouvel onglet), le lien mène à la page de la vidéo.
export default function ArticleCard({ article, headingLevel, onOpenVideo }: { article: CmsArticleCard; headingLevel: 2 | 3; onOpenVideo?: (slug: string) => void }) {
  const Heading = `h${headingLevel}` as const;
  const isVideo = article.kind === "video";
  const duration = article.video?.durationSeconds;
  return (
    <div className="fr-card fr-enlarge-link h-full [&_.fr-responsive-img]:aspect-auto! [&_.fr-responsive-img]:h-[155px]!">
      <div className="fr-card__body">
        <div className="fr-card__content p-6!">
          <div className="fr-card__start m-0! h-8! shrink-0! overflow-hidden!">
            {(isVideo || article.tags.length > 0) && (
              <ul className="fr-tags-group m-0! gap-2 [&_li]:flex [&_li]:p-0!">
                {isVideo && (
                  <li>
                    <p className="fr-badge fr-badge--sm fr-badge--blue-ecume m-0!">{duration ? `Vidéo · ${formatTimestamp(duration)}` : "Vidéo"}</p>
                  </li>
                )}
                {article.tags.map((tag) => (
                  <li key={tag.slug}>
                    <p className="fr-tag m-0!">{tag.name}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Heading className="fr-card__title m-0! mt-4! h-24! shrink-0! overflow-hidden! text-2xl! leading-8!">
            <Link
              className="fr-card__link line-clamp-3 after:hidden!"
              to={articlePath(article.slug)}
              onClick={(event) => {
                if (isVideo && onOpenVideo && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                  event.preventDefault();
                  onOpenVideo(article.slug);
                }
              }}
            >
              {article.title}
            </Link>
          </Heading>
          <p className="fr-card__desc m-0! mt-4! h-30! shrink-0! overflow-hidden!">
            <span className="line-clamp-5">{article.chapeau}</span>
          </p>
          <div className="fr-card__end m-0! mt-4! shrink-0! pt-2!">
            <p className="fr-card__detail fr-icon-arrow-right-line" aria-hidden="true">
              {isVideo ? "Voir la vidéo" : "Lire l'article"}
            </p>
          </div>
        </div>
      </div>
      <div className="fr-card__header">
        <div className="fr-card__img relative">
          <img className="fr-responsive-img" src={article.cover.url} alt="" loading="lazy" />
          {isVideo && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="fr-icon-play-circle-fill fr-icon--lg text-white drop-shadow" />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
