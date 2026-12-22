import { Link, useLoaderData } from "react-router";
import { STATIC_PAGES } from "~/config/site-pages";
import { getCmsBlogSitemapUrls, getCmsDispositifSitemapUrls, getCmsPageSitemapUrls, type CmsSitemapUrl } from "~/services/cms.server";
import { pageMeta } from "~/utils/seo";
import type { Route } from "./+types/plan-du-site";

export function meta({ location }: Route.MetaArgs): Route.MetaDescriptors {
  return pageMeta(location, { title: "Plan du site | TrouveTaMission.gouv.fr", robots: "noindex, follow" });
}

type Entry = { path: string; title: string; children?: Entry[] };

// Seules les URL titrées figurent au plan : les articles (liste sans fin) et les listes, déjà dans les pages fixes, n'en ont pas.
const titled = (urls: CmsSitemapUrl[]): Entry[] => urls.flatMap(({ path, title }) => (title ? [{ path, title }] : []));

// Mêmes contenus du CMS que le sitemap (hors noindex). CMS indisponible : les pages fixes seules.
export async function loader() {
  const [pages, blog, dispositifs] = await Promise.all([getCmsPageSitemapUrls(), getCmsBlogSitemapUrls(), getCmsDispositifSitemapUrls()]);
  const children: Record<string, Entry[]> = { "/actualites": titled(blog), "/dispositifs": titled(dispositifs) };
  const entries: Entry[] = STATIC_PAGES.map(({ path, title }) => ({ path, title, children: children[path] }));
  // Les pages du CMS suivent les dispositifs.
  entries.splice(entries.findIndex((entry) => entry.path === "/dispositifs") + 1, 0, ...titled(pages));
  return { entries };
}

function Entries({ entries }: { entries: Entry[] }) {
  return (
    <ul>
      {entries.map(({ path, title, children }) => (
        <li key={path} className="py-1">
          <Link className="fr-link" to={path}>
            {title}
          </Link>
          {!!children?.length && <Entries entries={children} />}
        </li>
      ))}
    </ul>
  );
}

export default function PlanDuSite() {
  const { entries } = useLoaderData<typeof loader>();
  return (
    <main id="contenu" tabIndex={-1}>
      <div className="fr-container max-w-3xl py-8 md:py-16">
        <h1>Plan du site</h1>
        <Entries entries={entries} />
      </div>
    </main>
  );
}
