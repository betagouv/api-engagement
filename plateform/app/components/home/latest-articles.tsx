import { Link } from "react-router";

import Highlight from "~/components/ui/highlight";
import type { CmsArticleCard } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";

// Un seul lien par carte, sur le titre (`fr-enlarge-link` rend toute la carte cliquable) ; la flèche ajoutée par le DSFR est masquée.
const LINK = "fr-card__link after:hidden!";

function Tags({ article }: { article: CmsArticleCard }) {
  if (article.tags.length === 0) return null;
  return (
    <div className="fr-card__start">
      <ul className="fr-tags-group">
        {article.tags.map((tag) => (
          <li key={tag.slug}>
            <p className="fr-tag">{tag.name}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cover({ article }: { article: CmsArticleCard }) {
  return (
    <div className="fr-card__img">
      <img className="fr-responsive-img" src={article.cover.url} alt={article.cover.alternativeText ?? ""} loading="lazy" />
    </div>
  );
}

// Article « à la une » : le plus récent, grande carte avec sa couverture.
function Featured({ article }: { article: CmsArticleCard }) {
  // Maquette : couverture en bandeau (≈ 2,5:1) sur desktop, rognée par object-fit.
  return (
    <div className="fr-card fr-enlarge-link h-full lg:[&_.fr-responsive-img]:aspect-[2.47/1]!">
      <div className="fr-card__body">
        <div className="fr-card__content">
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
    <div className="fr-card fr-enlarge-link">
      <div className="fr-card__body">
        <div className="fr-card__content">
          <h3 className="fr-card__title">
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

// Carte horizontale : vignette à gauche, tags et titre à droite.
function Compact({ article }: { article: CmsArticleCard }) {
  return (
    <div className="fr-card fr-card--horizontal fr-card--horizontal-tier fr-enlarge-link">
      <div className="fr-card__body">
        <div className="fr-card__content">
          <Tags article={article} />
          <h3 className="fr-card__title">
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

// Actualité de l'accueil : les trois derniers articles publiés du blog. Aucun article (CMS absent ou vide) : section omise.
export default function LatestArticles({ articles }: { articles: CmsArticleCard[] }) {
  const [featured, second, third] = articles;
  if (!featured) return null;

  return (
    <section className="bg-brown-cafe-creme-975 py-10 md:py-16" aria-labelledby="home-latest-articles-title">
      <div className="fr-container">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="home-latest-articles-title" className="fr-h2 fr-mb-2w">
              Toute l'actualité de l'<Highlight className="bg-green-emeraude-925">engagement en France</Highlight>
            </h2>
            <p className="fr-text--lg fr-mb-0">Articles, interviews vidéo et témoignages : découvre celles et ceux qui font vivre l'engagement.</p>
          </div>
          <Link to="/blog" className="fr-btn fr-btn--secondary shrink-0 justify-center">
            Toutes les actualités
          </Link>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className={second ? "" : "lg:col-span-2"}>
            <Featured article={featured} />
          </div>
          {second && (
            <div className="flex flex-col gap-6">
              <Stacked article={second} />
              {third && <Compact article={third} />}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
