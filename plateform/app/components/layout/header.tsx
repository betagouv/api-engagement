import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useRouteLoaderData } from "react-router";

import TtmLogoSvg from "~/assets/svg/ttm-logo.svg";
import MainNavigation from "~/components/layout/main-navigation";
import { useFocusTrap } from "~/hooks/useFocusTrap";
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
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  // Tablette et mobile : menu en modale (focus piégé, Échap, retour du focus sur le bouton). Sur desktop le bouton est masqué par le DSFR.
  // ponytail : un menu resté ouvert puis agrandi en desktop garde son état « ouvert » ; sans effet visible, le DSFR l'affiche en barre.
  useFocusTrap(menuRef, menuOpen, closeMenu);
  useEffect(closeMenu, [pathname]);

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
                      type="button"
                      className="fr-btn--menu fr-btn"
                      aria-controls={menuId}
                      aria-haspopup="dialog"
                      aria-expanded={menuOpen}
                      title="Menu"
                      onClick={() => setMenuOpen(true)}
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
        <div
          ref={menuRef}
          id={menuId}
          tabIndex={-1}
          role={menuOpen ? "dialog" : undefined}
          aria-modal={menuOpen ? true : undefined}
          aria-label={menuOpen ? "Menu" : undefined}
          className={`fr-header__menu fr-modal${menuOpen ? " fr-modal--opened" : ""}`}
        >
          <div className="fr-container">
            <button type="button" className="fr-btn--close fr-btn" aria-controls={menuId} title="Fermer" onClick={closeMenu}>
              Fermer
            </button>
            <MainNavigation items={items} onNavigate={closeMenu} />
          </div>
        </div>
      )}
    </header>
  );
}
