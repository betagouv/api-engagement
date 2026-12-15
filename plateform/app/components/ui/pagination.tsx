import { Link } from "react-router";

// Contrôle utilisé pour changer de page : boutons Première/Précédent/Suivant/Dernière, ou clic direct sur un numéro.
export type PaginationTrigger = "first" | "previous" | "next" | "last" | "direct";

interface PaginationProps {
  page: number;
  totalPages: number;
  // Mode boutons (listes filtrées sans changement d'URL). Sans `getHref`, obligatoire.
  onPageChange?: (page: number, trigger: PaginationTrigger) => void;
  // Mode liens : chaque page est une vraie adresse (SEO, navigation sans JavaScript), avec « première » et « dernière » page.
  getHref?: (page: number) => string;
  ariaLabel?: string;
  disabled?: boolean;
  hasNextPage?: boolean;
  pageItems?: number[];
}

const ELLIPSIS = "…";

function buildPageItems(page: number, totalPages: number): Array<number | typeof ELLIPSIS> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  if (page < 4) {
    return [1, 2, 3, 4, ELLIPSIS, totalPages];
  }
  if (page > totalPages - 3) {
    return [1, ELLIPSIS, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, ELLIPSIS, page - 1, page, page + 1, ELLIPSIS, totalPages];
}

export default function Pagination({ page, totalPages, onPageChange, getHref, ariaLabel = "Pagination", disabled = false, hasNextPage, pageItems }: PaginationProps) {
  if (totalPages <= 1) return null;
  if (getHref) return <LinkPagination page={page} totalPages={totalPages} getHref={getHref} ariaLabel={ariaLabel} pageItems={pageItems} />;

  const goTo = (target: number, trigger: PaginationTrigger) => {
    if (disabled || target < 1 || target === page) return;
    if (hasNextPage === undefined && target > totalPages) return;
    if (hasNextPage !== undefined && target > page && !hasNextPage) return;
    onPageChange?.(target, trigger);
  };

  const items = pageItems ?? buildPageItems(page, totalPages);
  const nextDisabled = disabled || (hasNextPage === undefined ? page === totalPages : !hasNextPage);
  // Sans total connu (`hasNextPage`), pas de saut direct à la dernière page.
  const showLastPage = hasNextPage === undefined;

  return (
    <nav role="navigation" className="fr-pagination" aria-label={ariaLabel}>
      <ul className="fr-pagination__list justify-center!">
        <li>
          <button type="button" className="fr-pagination__link fr-pagination__link--first" disabled={disabled || page === 1} onClick={() => goTo(1, "first")}>
            Première page
          </button>
        </li>
        <li>
          <button
            type="button"
            className="fr-pagination__link fr-pagination__link--prev fr-pagination__link--lg-label"
            disabled={disabled || page === 1}
            onClick={() => goTo(page - 1, "previous")}
          >
            Précédent
          </button>
        </li>

        {items.map((item, index) =>
          item === ELLIPSIS ? (
            <li key={`ellipsis-${index}`} className="max-md:hidden">
              <span className="fr-pagination__link" aria-hidden="true">
                {ELLIPSIS}
              </span>
            </li>
          ) : (
            // Mobile : seuls la page courante, la suivante et la dernière restent affichées.
            <li key={item} className={item === page || item === page + 1 || item === totalPages ? "" : "max-md:hidden"}>
              <button
                type="button"
                className="fr-pagination__link"
                aria-current={item === page ? "page" : undefined}
                aria-label={`Page ${item}${item === page ? ", page actuelle" : ""}${item === totalPages ? ", dernière page" : ""}`}
                disabled={disabled || (hasNextPage !== undefined && item > page && !hasNextPage)}
                onClick={() => goTo(item, "direct")}
              >
                {item}
              </button>
            </li>
          ),
        )}

        <li>
          <button
            type="button"
            className="fr-pagination__link fr-pagination__link--next fr-pagination__link--lg-label"
            disabled={nextDisabled}
            onClick={() => goTo(page + 1, "next")}
          >
            Suivant
          </button>
        </li>
        {showLastPage && (
          <li>
            <button type="button" className="fr-pagination__link fr-pagination__link--last" disabled={disabled || page === totalPages} onClick={() => goTo(totalPages, "last")}>
              Dernière page
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

// Pagination en liens : le DSFR désactive un contrôle sans objet (`aria-disabled`) plutôt que de le retirer.
function LinkPagination({
  page,
  totalPages,
  getHref,
  ariaLabel,
  pageItems,
}: {
  page: number;
  totalPages: number;
  getHref: (page: number) => string;
  ariaLabel: string;
  pageItems?: number[];
}) {
  const items = pageItems ?? buildPageItems(page, totalPages);
  const control = (target: number, className: string, label: string, disabled: boolean) =>
    disabled ? (
      <span className={`fr-pagination__link ${className}`} aria-disabled="true">
        {label}
      </span>
    ) : (
      <Link className={`fr-pagination__link ${className}`} to={getHref(target)}>
        {label}
      </Link>
    );

  return (
    <nav role="navigation" className="fr-pagination" aria-label={ariaLabel}>
      <ul className="fr-pagination__list justify-center!">
        <li>{control(1, "fr-pagination__link--first", "Première page", page === 1)}</li>
        <li>{control(page - 1, "fr-pagination__link--prev fr-pagination__link--lg-label", "Précédent", page === 1)}</li>
        {items.map((item, index) =>
          item === ELLIPSIS ? (
            <li key={`ellipsis-${index}`}>
              <span className="fr-pagination__link" aria-hidden="true">
                {ELLIPSIS}
              </span>
            </li>
          ) : (
            <li key={item}>
              <Link
                className="fr-pagination__link"
                to={getHref(item)}
                aria-current={item === page ? "page" : undefined}
                aria-label={`Page ${item}${item === page ? ", page actuelle" : ""}${item === totalPages ? ", dernière page" : ""}`}
              >
                {item}
              </Link>
            </li>
          ),
        )}
        <li>{control(page + 1, "fr-pagination__link--next fr-pagination__link--lg-label", "Suivant", page === totalPages)}</li>
        <li>{control(totalPages, "fr-pagination__link--last", "Dernière page", page === totalPages)}</li>
      </ul>
    </nav>
  );
}
