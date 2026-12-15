/**
 * Pages dont le bouton principal est fixé en bas d'écran en mobile (fiche mission) :
 * le footer doit réserver cet espace pour que ses dernières lignes ne soient pas masquées.
 */
export function hasMobileFixedBottomBar(pathname: string): boolean {
  return /\/missions\/[^/]+\/?$/.test(pathname);
}
