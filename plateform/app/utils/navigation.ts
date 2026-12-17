import type { CmsNavLink, CmsNavigation } from "~/types/cms";

export type NavLeaf = { label: string; href: string; newTab: boolean };
// Une entrée est un lien, ou un dépliant (sans lien propre) qui regroupe des liens.
export type NavItem = NavLeaf | { label: string; children: NavLeaf[] };

export const isNavGroup = (item: NavItem): item is { label: string; children: NavLeaf[] } => "children" in item;

// Chemin du site ou adresse https : tout autre schéma (javascript:…) ou « //hote » (URL absolue pour le navigateur) est refusé.
const SAFE_URL = /^(\/(?!\/)|https:\/\/)\S*$/;

function resolveHref(link: CmsNavLink): string | null {
  switch (link.type) {
    case "page":
      return link.page ? `/${link.page.slug}` : null;
    case "article":
      return link.article ? `/actualites/${link.article.slug}` : null;
    case "dispositif":
      return link.dispositif ? `/dispositifs/${link.dispositif.slug}` : null;
    case "url":
      return link.url && SAFE_URL.test(link.url) ? link.url : null;
    default:
      return null;
  }
}

const toLeaf = (link: CmsNavLink): NavLeaf | null => {
  const href = resolveHref(link);
  return href ? { label: link.label, href, newTab: Boolean(link.openInNewTab) } : null;
};

// Navigation du CMS → entrées affichables. Une cible non publiée est écartée, et un dépliant sans lien restant disparaît avec elle.
export function resolveNavigation(navigation: CmsNavigation | null): NavItem[] {
  const items: NavItem[] = [];
  for (const link of navigation?.items ?? []) {
    if (link.children?.length) {
      const children = link.children.flatMap((child) => toLeaf(child) ?? []);
      if (children.length) items.push({ label: link.label, children });
    } else {
      const leaf = toLeaf(link);
      if (leaf) items.push(leaf);
    }
  }
  return items;
}

// Pas de navigation sur les parcours guidés : quiz, résultats et fiche mission (/missions/<id>, /results/<id>/missions/<id>). Une page du CMS
// peut aussi la masquer (`hideNavigation`). Sans entrée à afficher, ni menu, ni burger, ni lien d'évitement.
const NO_NAVIGATION_PATH = /^\/(quiz|results)(\/|$)|^\/missions\/./;
export const isNavigationVisible = (items: NavItem[], pathname: string, hiddenByPage = false): boolean => items.length > 0 && !hiddenByPage && !NO_NAVIGATION_PATH.test(pathname);

// Lien de la page courante (adresse identique, hors paramètres et ancre) : « Comparer les dispositifs » (/dispositifs) ne reste donc pas actif sur chaque dispositif.
export const isNavLeafActive = (leaf: NavLeaf, pathname: string): boolean => leaf.href.split(/[?#]/)[0] === pathname;
