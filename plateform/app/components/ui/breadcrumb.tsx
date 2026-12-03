import { useId } from "react";
import { Link } from "react-router";

type Item = { label: string; to?: string };

// Fil d'Ariane DSFR (RGAA 12.6) : le dernier élément est la page courante (sans lien, `aria-current="page"`).
// Le bouton « Voir le fil d'Ariane » et son repli sont pilotés par le JavaScript du DSFR (entry.client.tsx).
export default function Breadcrumb({ items }: { items: Item[] }) {
  const id = useId();
  return (
    <nav role="navigation" className="fr-breadcrumb" aria-label="vous êtes ici :">
      <button type="button" className="fr-breadcrumb__button" aria-expanded="false" aria-controls={id}>
        Voir le fil d’Ariane
      </button>
      <div className="fr-collapse" id={id}>
        <ol className="fr-breadcrumb__list">
          {items.map(({ label, to }) => (
            <li key={label}>
              {to ? (
                <Link className="fr-breadcrumb__link" to={to}>
                  {label}
                </Link>
              ) : (
                <span className="fr-breadcrumb__link" aria-current="page">
                  {label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </nav>
  );
}
