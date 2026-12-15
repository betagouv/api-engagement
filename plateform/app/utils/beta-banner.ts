// Bandeau de feedback (quiz, résultats) : la fermeture est mémorisée 30 jours dans un cookie propre à chaque page. Le
// serveur lit celui du quiz pour rendre la page directement avec ou sans bandeau : affiché seulement après
// l'hydratation, il décalerait toute la page (CLS). Sur les résultats, la liste est chargée côté client : pas d'enjeu.

export type BetaBannerSource = "quiz" | "results";

const DISMISS_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function betaBannerCookieName(source: BetaBannerSource): string {
  return `plateform_beta_banner_dismissed_${source}`;
}

export function isBetaBannerDismissed(cookieHeader: string, source: BetaBannerSource): boolean {
  const prefix = `${betaBannerCookieName(source)}=`;
  return cookieHeader.split(";").some((part) => part.trim().startsWith(prefix));
}

export function betaBannerDismissCookie(source: BetaBannerSource, secure: boolean): string {
  return `${betaBannerCookieName(source)}=1; Path=/; Max-Age=${DISMISS_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
