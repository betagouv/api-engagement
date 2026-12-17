import { useLocation, useMatches, useRouteLoaderData } from "react-router";
import type { loader } from "~/root";
import { isNavigationVisible, type NavItem } from "~/utils/navigation";

// Entrées de la navigation et savoir si elle s'affiche ici (adresse, ou page du CMS qui la masque). Sans données de la route racine
// (elle-même en échec) : pas de navigation.
export function useNavigationVisible(): { items: NavItem[]; visible: boolean } {
  const { pathname } = useLocation();
  const items = useRouteLoaderData<typeof loader>("root")?.navigation ?? [];
  const hiddenByPage = useMatches().some((match) => (match.loaderData as { page?: { hideNavigation?: boolean } } | undefined)?.page?.hideNavigation === true);
  return { items, visible: isNavigationVisible(items, pathname, hiddenByPage) };
}
