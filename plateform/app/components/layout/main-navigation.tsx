import { useEffect, useId } from "react";
import { Link, useLocation } from "react-router";
import { trackNavClicked } from "~/services/tracking/events";
import { useQuizStore } from "~/stores/quiz";
import { isNavGroup, isNavLeafActive, type NavItem, type NavLeaf } from "~/utils/navigation";

const QUIZ_PATH = "/quiz/age";

// Navigation principale DSFR (fr-nav) : le JS du DSFR (chargé dans entry.client) gère l'ouverture des dépliants, Échap, le clic en dehors
// et le focus à partir du balisage (aria-controls) : pas d'état React ici, il entrerait en conflit avec lui.
function NavLink({ leaf, pathname }: { leaf: NavLeaf; pathname: string }) {
  const current = isNavLeafActive(leaf, pathname) ? ("page" as const) : undefined;
  const isQuiz = leaf.href === QUIZ_PATH;
  const onClick = () => {
    // Quiz : reset avant de tracer, pour que nav.clicked porte le quiz_attempt_id du nouveau funnel (comme les CTA des pages).
    if (isQuiz) useQuizStore.getState().reset();
    // Le menu replié (tablette, mobile) rend les mêmes liens : un seul point de tracking pour tous les formats.
    trackNavClicked({ navItem: leaf.id, navLabel: leaf.label, navSlug: leaf.slug, destinationPath: leaf.href, originPage: pathname });
  };
  // Le quiz s'ouvre toujours dans l'onglet courant : la provenance passe par le state de navigation, perdu dans un nouveau document.
  if (leaf.newTab && !isQuiz) {
    return (
      <a className="fr-nav__link" aria-current={current} href={leaf.href} target="_blank" rel="noopener noreferrer" title={`${leaf.label} - nouvelle fenêtre`} onClick={onClick}>
        {leaf.label}
      </a>
    );
  }
  return leaf.href.startsWith("/") ? (
    <Link className="fr-nav__link" aria-current={current} to={leaf.href} state={isQuiz ? { entrySource: "navigation" } : undefined} onClick={onClick}>
      {leaf.label}
    </Link>
  ) : (
    <a className="fr-nav__link" aria-current={current} href={leaf.href} onClick={onClick}>
      {leaf.label}
    </a>
  );
}

export default function MainNavigation({ items }: { items: NavItem[] }) {
  const { pathname } = useLocation();
  const id = useId();

  // Un changement de page (navigation côté client, sans rechargement) referme le dépliant resté ouvert.
  useEffect(() => {
    document.querySelectorAll<HTMLElement>('#navigation .fr-nav__btn[aria-expanded="true"]').forEach((button) => button.click());
  }, [pathname]);

  return (
    <nav id="navigation" tabIndex={-1} className="fr-nav" aria-label="Menu principal">
      <ul className="fr-nav__list">
        {items.map((item, index) => {
          if (!isNavGroup(item)) {
            return (
              <li key={index} className="fr-nav__item">
                <NavLink leaf={item} pathname={pathname} />
              </li>
            );
          }
          const menuId = `${id}-menu-${index}`;
          return (
            <li key={index} className="fr-nav__item">
              <button
                type="button"
                className="fr-nav__btn"
                aria-expanded="false"
                aria-controls={menuId}
                aria-current={item.children.some((child) => isNavLeafActive(child, pathname)) ? "true" : undefined}
              >
                {item.label}
              </button>
              <div id={menuId} className="fr-collapse fr-menu">
                <ul className="fr-menu__list">
                  {item.children.map((child, childIndex) => (
                    <li key={childIndex}>
                      <NavLink leaf={child} pathname={pathname} />
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
