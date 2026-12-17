import type { CmsNavLink, CmsNavigation } from "~/types/cms";

// `id` : identifiant stable pour le tracking (cible du CMS ou URL), indépendant du libellé et du slug.
export type NavLeaf = { id: string; label: string; href: string; newTab: boolean; slug?: string };
// Une entrée est un lien, ou un dépliant (sans lien propre) qui regroupe des liens.
export type NavItem = NavLeaf | { label: string; children: NavLeaf[] };

export const isNavGroup = (item: NavItem): item is { label: string; children: NavLeaf[] } => "children" in item;

// Chemin du site ou adresse https : tout autre schéma (javascript:…) ou « //hote » (URL absolue pour le navigateur) est refusé.
const SAFE_URL = /^(\/(?!\/)|https:\/\/)\S*$/;

// Adresse + identifiant stable : le documentId de la cible survit à un renommage de page (slug) ; une URL libre est son propre identifiant.
function resolveTarget(link: CmsNavLink): { href: string; id: string; slug?: string } | null {
  const target = (type: string, path: string, entry: CmsNavLink["page"]) =>
    entry ? { href: `${path}${entry.slug}`, id: `${type}:${entry.documentId ?? entry.slug}`, slug: entry.slug } : null;
  switch (link.type) {
    case "page":
      return target("page", "/", link.page);
    case "article":
      return target("article", "/actualites/", link.article);
    case "dispositif":
      return target("dispositif", "/dispositifs/", link.dispositif);
    case "url":
      return link.url && SAFE_URL.test(link.url) ? { href: link.url, id: `url:${link.url}` } : null;
    default:
      return null;
  }
}

const toLeaf = (link: CmsNavLink): NavLeaf | null => {
  const target = resolveTarget(link);
  return target ? { ...target, label: link.label, newTab: Boolean(link.openInNewTab) } : null;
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
