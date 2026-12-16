import { useEffect, useId, useRef } from "react";
import { Link, useLocation, useRouteLoaderData } from "react-router";

import TtmLogoSvg from "~/assets/svg/ttm-logo.svg";
import MainNavigation from "~/components/layout/main-navigation";
import type { loader } from "~/root";
import { isNavigationVisible } from "~/utils/navigation";

export const SERVICE_TITLE = "TrouveTaMission.gouv.fr";
export const SERVICE_TAGLINE = "Tout l’engagement public à portée de clic";

export default function Header() {
  const { pathname } = useLocation();
  // Absent quand la route racine elle-même échoue : pas de navigation.
  const items = useRouteLoaderData<typeof loader>("root")?.navigation ?? [];
  const hasNavigation = isNavigationVisible(items, pathname);
  const menuId = useId();
  const burgerRef = useRef<HTMLButtonElement>(null);
  // Lien d'évitement « Menu » : tant que le menu est replié derrière le burger (tablette, mobile), il l'ouvre au lieu de viser une cible masquée.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href="#navigation"]') : null;
      if (link && burgerRef.current?.offsetParent) {
        event.preventDefault();
        burgerRef.current.click();
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Retour SIG : même header sur toutes les pages, quiz compris, en mobile comme en desktop.
  // Le DSFR passe le nom du service sous le bloc marque en mobile. Les liens « Retour » vivent dans les pages.
  return (
    <header role="banner" className="fr-header">
      <div className="fr-header__body">
        <div className="fr-container">
          <div className="fr-header__body-row">
            <div className="fr-header__brand fr-enlarge-link">
              <div className="fr-header__brand-top">
                <div className="fr-header__logo">
                  <p className="fr-logo">
                    République
                    <br />
                    Française
                  </p>
                </div>
                <div className="fr-header__operator">
                  <img src={TtmLogoSvg} alt="TrouveTaMission.gouv.fr" width={149} height={78} className="h-auto w-24 lg:w-38" />
                </div>
                {hasNavigation && (
                  <div className="fr-header__navbar">
                    <button
                      ref={burgerRef}
                      type="button"
                      className="fr-btn--menu fr-btn"
                      id={`${menuId}-burger`}
                      data-fr-opened="false"
                      aria-controls={menuId}
                      aria-haspopup="menu"
                      title="Menu"
                    >
                      Menu
                    </button>
                  </div>
                )}
              </div>
              <div className="fr-header__service">
                <Link to="/" title={`Accueil — ${SERVICE_TITLE}`}>
                  <p className="fr-header__service-title">{SERVICE_TITLE}</p>
                </Link>
                <p className="fr-header__service-tagline">{SERVICE_TAGLINE}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      {hasNavigation && (
        <div id={menuId} className="fr-header__menu fr-modal" aria-labelledby={`${menuId}-burger`}>
          <div className="fr-container">
            <button type="button" className="fr-btn--close fr-btn" aria-controls={menuId} title="Fermer">
              Fermer
            </button>
            <MainNavigation items={items} />
          </div>
        </div>
      )}
    </header>
  );
}
