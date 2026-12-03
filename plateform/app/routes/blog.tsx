import { data, Link, redirect, useLoaderData } from "react-router";

import ArticleCard from "~/components/blog/article-card";
import Breadcrumb from "~/components/ui/breadcrumb";
import Pagination from "~/components/ui/pagination";
import { getCmsArticleList, getCmsBlogTags } from "~/services/cms.server";
import { BLOG } from "~/utils/blog";
import { pageMeta } from "~/utils/seo";

import type { Route } from "./+types/blog";

// Liste des articles (/blog) et d'une catégorie (/blog/categorie/<slug>) : même page, filtrée par le tag de l'URL. Chaque filtre et
// chaque page de la pagination a sa propre adresse indexable (canonical vers elle-même).
export function meta({ loaderData, location }: Route.MetaArgs): Route.MetaDescriptors {
  if (!loaderData) return [{ title: "Page introuvable" }];
  const { tag, list } = loaderData;
  const suffix = list.page > 1 ? ` – page ${list.page}` : "";
  return pageMeta(
    // Le canonical doit porter la page de la pagination : `location.pathname` n'a pas la query string.
    { pathname: `${location.pathname}${list.page > 1 ? `?page=${list.page}` : ""}` },
    {
      title: `${tag ? `${tag.name} | ` : ""}${BLOG.seoTitle}${suffix}`,
      description: tag ? `Les articles de la catégorie « ${tag.name} ».` : BLOG.seoDescription,
    },
  );
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const pageParam = url.searchParams.get("page");
  const page = pageParam === null ? 1 : Number(pageParam);
  if (!Number.isInteger(page) || page < 1) throw data("Page introuvable", { status: 404 });
  // Une seule adresse pour la première page.
  if (pageParam === "1") throw redirect(url.pathname, 301);

  const tags = await getCmsBlogTags();
  const tag = params.slug ? tags.find((candidate) => candidate.slug === params.slug) : undefined;
  // Catégorie inconnue ou sans article publié : 404 plutôt qu'une page vide indexable.
  if (params.slug && !tag) throw data("Catégorie introuvable", { status: 404 });

  const list = await getCmsArticleList({ tag: tag?.slug, page });
  if (page > Math.max(list.pageCount, 1)) throw data("Page introuvable", { status: 404 });
  return { tags, tag, list };
}

export default function Blog() {
  const { tags, tag, list } = useLoaderData<typeof loader>();
  const base = tag ? `/blog/categorie/${tag.slug}` : "/blog";
  const pill = "fr-tag aria-[current=page]:bg-blue-france-sun! aria-[current=page]:text-white!";

  return (
    <main id="contenu" tabIndex={-1}>
      <header className="bg-brown-cafe-creme-975 pb-8 md:pb-12">
        <div className="fr-container">
          <Breadcrumb items={[{ label: "Accueil", to: "/" }, tag ? { label: "Les articles", to: "/blog" } : { label: "Les articles" }, ...(tag ? [{ label: tag.name }] : [])]} />
          <h1 className="fr-mb-2w">{BLOG.title}</h1>
          <p className="fr-text--lead fr-mb-0">{BLOG.subtitle}</p>
        </div>
      </header>

      <div className="fr-container py-8 md:py-12">
        {tags.length > 0 && (
          <nav aria-label="Filtrer les articles par catégorie" className="fr-mb-4w">
            <ul className="fr-tags-group">
              <li>
                <Link className={pill} to="/blog" aria-current={tag ? undefined : "page"}>
                  Tous les articles
                </Link>
              </li>
              {tags.map((candidate) => (
                <li key={candidate.slug}>
                  <Link className={pill} to={`/blog/categorie/${candidate.slug}`} aria-current={candidate.slug === tag?.slug ? "page" : undefined}>
                    {candidate.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <h2 className="fr-sr-only">{tag ? `Articles de la catégorie ${tag.name}` : "Tous les articles"}</h2>
        {list.articles.length === 0 ? (
          <p>Aucun article pour le moment.</p>
        ) : (
          <ul className="fr-raw-list fr-grid-row fr-grid-row--gutters">
            {list.articles.map((article) => (
              <li key={article.slug} className="fr-col-12 fr-col-md-6 fr-col-lg-4">
                <ArticleCard article={article} headingLevel={3} />
              </li>
            ))}
          </ul>
        )}

        <div className="fr-mt-6w">
          <Pagination page={list.page} totalPages={list.pageCount} getHref={(target) => (target > 1 ? `${base}?page=${target}` : base)} ariaLabel="Pagination des articles" />
        </div>
      </div>
    </main>
  );
}
