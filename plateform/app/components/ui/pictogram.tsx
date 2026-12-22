// Pictogramme DSFR en `<use>` : ses trois calques suivent le thème, ce qu'un `<img>` ne permet pas.
// `src` doit être servi en fichier (voir `assetsInlineLimit`) : `<use>` refuse les data URI.
export default function Pictogram({ src, className }: { src: string; className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" className={`fr-artwork ${className ?? ""}`} viewBox="0 0 80 80">
      <use className="fr-artwork-decorative" href={`${src}#artwork-decorative`} />
      <use className="fr-artwork-minor" href={`${src}#artwork-minor`} />
      <use className="fr-artwork-major" href={`${src}#artwork-major`} />
    </svg>
  );
}
