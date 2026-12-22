// Liens d'évitement DSFR (RGAA 12.7). Doit rester le premier élément focusable du <body>.
// Le lien « Menu » n'existe que si la navigation est affichée (sinon il n'aurait pas de cible).
export default function SkipLinks({ hasMenu = false }: { hasMenu?: boolean }) {
  return (
    <div className="fr-skiplinks">
      <nav className="fr-container" role="navigation" aria-label="Accès rapide">
        <ul className="fr-skiplinks__list">
          <li>
            <a className="fr-link" href="#contenu">
              Contenu
            </a>
          </li>
          {hasMenu && (
            <li>
              <a className="fr-link" href="#navigation">
                Menu
              </a>
            </li>
          )}
          <li>
            <a className="fr-link" href="#footer">
              Pied de page
            </a>
          </li>
        </ul>
      </nav>
    </div>
  );
}
