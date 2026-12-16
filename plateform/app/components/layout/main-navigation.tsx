import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { isNavGroup, isNavLeafActive, type NavItem, type NavLeaf } from "~/utils/navigation";

// Navigation principale DSFR (fr-nav). Le DSFR n'est chargé qu'en CSS : l'ouverture des dépliants est gérée ici.
function NavLink({ leaf, pathname, onNavigate }: { leaf: NavLeaf; pathname: string; onNavigate: () => void }) {
  const isExternal = !leaf.href.startsWith("/");
  const common = {
    className: "fr-nav__link",
    "aria-current": isNavLeafActive(leaf, pathname) ? ("page" as const) : undefined,
    onClick: onNavigate,
  };
  if (leaf.newTab) {
    return (
      <a {...common} href={leaf.href} target="_blank" rel="noopener noreferrer" title={`${leaf.label} - nouvelle fenêtre`}>
        {leaf.label}
      </a>
    );
  }
  return isExternal ? (
    <a {...common} href={leaf.href}>
      {leaf.label}
    </a>
  ) : (
    <Link {...common} to={leaf.href}>
      {leaf.label}
    </Link>
  );
}

export default function MainNavigation({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  const { pathname } = useLocation();
  const id = useId();
  const navRef = useRef<HTMLElement>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  // Un dépliant se ferme au changement de page, au clic en dehors et à Échap (le focus revient alors sur son bouton).
  useEffect(() => setOpenIndex(null), [pathname]);
  useEffect(() => {
    if (openIndex === null) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!navRef.current?.contains(event.target as Node)) setOpenIndex(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenIndex(null);
      navRef.current?.querySelector<HTMLElement>(`[data-nav-index="${openIndex}"]`)?.focus();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openIndex]);

  const navigate = () => {
    setOpenIndex(null);
    onNavigate();
  };

  return (
    <nav ref={navRef} id="navigation" tabIndex={-1} className="fr-nav" aria-label="Menu principal">
      <ul className="fr-nav__list">
        {items.map((item, index) => {
          if (!isNavGroup(item)) {
            return (
              <li key={index} className="fr-nav__item">
                <NavLink leaf={item} pathname={pathname} onNavigate={navigate} />
              </li>
            );
          }
          const open = openIndex === index;
          const menuId = `${id}-menu-${index}`;
          return (
            <li key={index} className="fr-nav__item">
              <button
                type="button"
                className="fr-nav__btn"
                data-nav-index={index}
                aria-expanded={open}
                aria-controls={menuId}
                aria-current={item.children.some((child) => isNavLeafActive(child, pathname)) ? "true" : undefined}
                onClick={() => setOpenIndex(open ? null : index)}
              >
                {item.label}
              </button>
              <div id={menuId} className={`fr-collapse fr-menu${open ? " fr-collapse--expanded" : ""}`}>
                <ul className="fr-menu__list">
                  {item.children.map((child, childIndex) => (
                    <li key={childIndex}>
                      <NavLink leaf={child} pathname={pathname} onNavigate={navigate} />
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
