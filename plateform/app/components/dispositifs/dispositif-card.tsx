import { Link } from "react-router";

import type { CmsDispositifCard } from "~/services/cms.server";
import { dispositifPath, dispositifTags } from "~/utils/dispositifs";

// Carte DSFR d'un dispositif (image décorative, `alt` vide) : un seul lien, sur le titre (`fr-enlarge-link` rend toute la carte cliquable).
// « Découvrir ce dispositif » est décoratif : un second lien au nom ambigu serait un défaut RGAA 6.1.
export default function DispositifCard({ dispositif }: { dispositif: CmsDispositifCard }) {
  const tags = dispositifTags(dispositif.cardTags);
  return (
    <div className="fr-card fr-card--no-icon fr-enlarge-link h-full">
      <div className="fr-card__body px-6!">
        <div className="fr-card__content -mx-6! p-6!">
          <h2 className="fr-card__title text-2xl! leading-8!">
            <Link className="fr-card__link" to={dispositifPath(dispositif.slug)}>
              {dispositif.name}
            </Link>
          </h2>
          <p className="fr-card__desc mt-2! text-base! leading-6!">{dispositif.cardDescription}</p>
          <div className="fr-card__end justify-end!">
            {tags.length > 0 && (
              <ul className="fr-raw-list mb-4! flex flex-wrap gap-2">
                {tags.map((tag) => (
                  <li key={tag}>
                    <p className="fr-tag fr-tag--sm">{tag}</p>
                  </li>
                ))}
              </ul>
            )}
            <p className="fr-card__detail fr-icon-arrow-right-line" aria-hidden="true">
              Découvrir ce dispositif
            </p>
          </div>
        </div>
      </div>
      <div className="fr-card__header">
        <div className="fr-card__img">
          <img className="fr-responsive-img aspect-video object-cover" src={dispositif.cardImage.url} alt="" loading="lazy" />
        </div>
      </div>
    </div>
  );
}
