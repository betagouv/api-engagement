import { Link } from "react-router";

// Présentation unique des cartes mission (résultats de matching, liste /missions, landings) : image
// sans surimpression, tag domaine, titre, tags et annonceur, plus un bouton email optionnel.
// Le titre est le seul vrai lien vers la fiche (clavier et lecteur d'écran). La photo et « Détails » y mènent aussi à la
// souris et au doigt, mais sont retirés du parcours (`tabIndex={-1}` + `aria-hidden`) : pas de lien redondant à chaque carte.
// La carte n'est pas cliquable en entier (DSFR : le cœur est une seconde action) ; « Détails » signale qu'elle l'est (retour SIG).
// Les appelants n'ont pas les mêmes données (matching vs browse) ni le même tracking : la carte ne
// reçoit que du déjà mis en forme et ne calcule ni les tags ni le lien.
export default function MissionCard({
  image,
  domainLabel,
  title,
  to,
  state,
  onClick,
  tags,
  publisherName,
  publisherLogo,
  onEmailClick,
}: {
  image: string | null;
  domainLabel: string | null;
  title: string;
  to?: string;
  state?: unknown;
  onClick?: () => void;
  tags?: string[];
  publisherName: string | null;
  publisherLogo: string | null;
  onEmailClick?: () => void;
}) {
  return (
    // Avec tags : hauteur minimale dès md (grilles, cartes alignées sur la plus haute de la rangée) ; une carte au contenu maximal
    // (cœur, titre sur 3 lignes, 2 rangées de tags, logo) grandit au lieu de laisser déborder son pied. Au contenu en mobile (liste sur 1 colonne ; les carrousels étirent à la plus haute).
    // Sans tags (cartes d’exemple de la home et des landings) : hauteur au contenu.
    // Focus clavier du titre affiché sur toute la carte (style de focus DSFR) ; le cœur garde son propre focus.
    <div
      className={`border-border-default-grey bg-background shadow-card flex w-full flex-col border has-[h3_a:focus-visible]:outline-2 has-[h3_a:focus-visible]:outline-offset-2 has-[h3_a:focus-visible]:outline-[#0a76f6] ${tags ? "h-full md:min-h-90" : "h-full"}`}
    >
      {to ? (
        <Link to={to} state={state} onClick={onClick} tabIndex={-1} aria-hidden="true" className="block bg-none!">
          {image ? <img className="h-30 w-full object-cover" src={image} alt="" loading="lazy" /> : <div className="bg-beige-gris-galet h-30 w-full" />}
        </Link>
      ) : image ? (
        <img className="h-30 w-full object-cover" src={image} alt="" loading="lazy" />
      ) : (
        <div className="bg-beige-gris-galet h-30 w-full" />
      )}

      <div className="relative flex flex-1 flex-col px-4 py-3 gap-4">
        {/* Cœur en absolute au-dessus du titre : le titre garde toute la largeur de la carte. */}
        {onEmailClick && (
          <button
            type="button"
            className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-heart-line absolute! top-2 right-4 w-8! h-8! text-xs!"
            title="Recevoir cette mission par e-mail"
            onClick={onEmailClick}
          >
            Recevoir cette mission par e-mail
          </button>
        )}
        <div className="flex min-w-0 flex-col gap-2">
          {domainLabel && (
            <span
              title={domainLabel}
              className={`bg-action-low-blue-france text-blue-france-sun rounded-full px-2.5 block leading-4! text-xs uppercase w-fit! ${onEmailClick ? "max-w-[calc(100%-2.5rem)]" : "max-w-full"}`}
            >
              {domainLabel}
            </span>
          )}
          {/* title : intitulé complet au survol quand il est tronqué (3 lignes avec tags, 1 ligne sans : carte de 215 px de la maquette). */}
          <h3 title={title} className={`text-blue-france-sun! m-0! font-bold! text-base! leading-6! ${tags ? "line-clamp-3" : "line-clamp-1"} ${onEmailClick ? "mt-1!" : ""}`}>
            {to ? (
              <Link to={to} state={state} onClick={onClick} className="bg-none! outline-none! hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h3>
        </div>

        {tags && (
          // Tags et annonceur calés en bas de la carte : l'espace libre se place entre le titre et les tags.
          // 2 rangées de tags maximum (24px + 8px + 24px) ; un tag trop long est tronqué, jamais sur deux lignes.
          <div className="mt-auto flex max-h-14 shrink-0 flex-wrap content-start gap-2 overflow-hidden">
            {tags.map((tag) => (
              <span key={tag} title={tag} className="bg-(--background-contrast-grey) text-label-grey block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs! leading-5!">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className={`flex items-center justify-between gap-3 ${tags ? "" : "mt-auto"}`}>
          {/* RGAA 1.1: if the publisher has no name, don't display the logo */}
          {publisherName ? (
            <div className="text-mention-grey flex min-w-0 items-center gap-2 text-sm">
              {publisherLogo && <img src={publisherLogo} alt="" aria-hidden="true" className="h-8 max-w-12 bg-white object-contain" loading="lazy" />}
              <span className="line-clamp-1">{publisherName}</span>
            </div>
          ) : (
            <span />
          )}
          {to && (
            <Link to={to} state={state} onClick={onClick} tabIndex={-1} aria-hidden="true" className="fr-link fr-icon-arrow-right-line fr-link--icon-right shrink-0">
              Détails
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
