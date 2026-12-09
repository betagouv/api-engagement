import { Link } from "react-router";

import Highlight from "~/components/ui/highlight";
import type { CmsArticleCard } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";

// Un seul lien par carte, sur le titre (`fr-enlarge-link` rend toute la carte cliquable) ; la flèche ajoutée par le DSFR est masquée.
const LINK = "fr-card__link after:hidden!";

// Les classes `fr-card__*` ne peuvent pas être ciblées par une variante Tailwind (`__` y est lu comme des espaces) : les marges sont posées
// directement sur chaque élément. `fr-tags-group` et ses `li` portent des marges DSFR qu'on remet à zéro pour garder 8 px entre les tags.
function Tags({ article, small = false, gap = "mb-3!", max }: { article: CmsArticleCard; small?: boolean; gap?: string; max?: number }) {
  if (article.tags.length === 0) return null;
  const tags = article.tags.slice(0, max);
  return (
    <div className={`fr-card__start ${gap}`}>
      <ul className="fr-tags-group m-0! gap-2 [&_li]:flex [&_li]:p-0!">
        {tags.map((tag) => (
          <li key={tag.slug}>
            <p className={small ? "fr-tag fr-tag--sm m-0!" : "fr-tag m-0!"}>{tag.name}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cover({ article }: { article: CmsArticleCard }) {
  return (
    <div className="fr-card__img">
      <img className="fr-responsive-img" src={article.cover.url} alt="" loading="lazy" />
    </div>
  );
}

// Premier article « à la une » : grande carte avec sa couverture.
function Featured({ article }: { article: CmsArticleCard }) {
  // Maquette (desktop, 1200 px) : couverture 790 × 321 rognée par object-fit, contenu à 24 px / 32 px, tags à 12 px du titre.
  return (
    <div className="fr-card fr-enlarge-link h-full lg:[&_.fr-responsive-img]:aspect-[790/321]!">
      <div className="fr-card__body">
        <div className="fr-card__content px-8! pt-6! pb-[21px]!">
          <Tags article={article} />
          <h3 className="fr-card__title md:text-[1.75rem]! md:leading-9!">
            <Link className={LINK} to={articlePath(article.slug)}>
              {article.title}
            </Link>
          </h3>
        </div>
      </div>
      <div className="fr-card__header">
        <Cover article={article} />
        <ul className="fr-badges-group">
          <li>
            <p className="fr-badge fr-badge--sm fr-badge--purple-glycine">À la une</p>
          </li>
        </ul>
      </div>
    </div>
  );
}

// Carte verticale : couverture et titre.
function Stacked({ article }: { article: CmsArticleCard }) {
  return (
    <div className="fr-card fr-enlarge-link lg:[&_.fr-responsive-img]:aspect-[382/216]!">
      <div className="fr-card__body">
        <div className="fr-card__content p-5!">
          <h3 className="fr-card__title text-[1.25rem]! leading-7!">
            <Link className={LINK} to={articlePath(article.slug)}>
              {article.title}
            </Link>
          </h3>
        </div>
      </div>
      <div className="fr-card__header">
        <Cover article={article} />
      </div>
    </div>
  );
}

// Carte horizontale (maquette : 16 px de marge, vignette carrée de 120 px, titre en gris sombre). Mise en page propre plutôt que
// `fr-card--horizontal`, dont l'image occupe tout un tiers de la hauteur de la carte.
function Compact({ article }: { article: CmsArticleCard }) {
  return (
    <div className="fr-enlarge-link flex gap-4 border border-border-default-grey bg-background p-4">
      <div className="size-30 shrink-0 overflow-hidden">
        <img className="size-full object-cover" src={article.cover.url} alt="" loading="lazy" />
      </div>
      <div className="min-w-0 flex-1">
        <Tags article={article} small max={1} />
        <h3 className="fr-card__title text-[1.25rem]! leading-7!">
          <Link className="fr-card__link text-title-grey! after:hidden!" to={articlePath(article.slug)}>
            {article.title}
          </Link>
        </h3>
      </div>
    </div>
  );
}

// Actualité de l'accueil : les articles « à la une » du blog (3 au plus). Aucun article (CMS absent ou vide) : section omise.
export default function LatestArticles({ articles }: { articles: CmsArticleCard[] }) {
  const [featured, second, third] = articles;
  if (!featured) return null;

  return (
    <section className="bg-brown-cafe-creme-975 py-10 md:py-15" aria-labelledby="home-latest-articles-title">
      <div className="fr-container">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="home-latest-articles-title" className="fr-h2 mb-3!">
              Toute l'actualité de l'<Highlight className="bg-green-emeraude-925">engagement en France</Highlight>
            </h2>
            <p className="fr-text--lg mb-0!">Articles et témoignages : découvre celles et ceux qui font vivre l'engagement.</p>
          </div>
          <Link to="/actualites" className="fr-btn fr-btn--lg fr-btn--secondary shrink-0 justify-center">
            Toutes les actualités
          </Link>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_384px]">
          <div className={second ? "" : "lg:col-span-2"}>
            <Featured article={featured} />
          </div>
          {second && (
            <div className="flex flex-col gap-4">
              <Stacked article={second} />
              {third && <Compact article={third} />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
