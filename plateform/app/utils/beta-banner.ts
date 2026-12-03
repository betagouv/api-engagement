// Bandeau de feedback du quiz : la fermeture est mémorisée 30 jours dans un cookie. Le serveur le lit pour rendre
// la page directement avec ou sans bandeau : affiché seulement après l'hydratation, il décalerait toute la page (CLS).

export const BETA_BANNER_COOKIE_NAME = "plateform_beta_banner_dismissed_quiz";

const DISMISS_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export function isBetaBannerDismissed(cookieHeader: string): boolean {
  const prefix = `${BETA_BANNER_COOKIE_NAME}=`;
  return cookieHeader.split(";").some((part) => part.trim().startsWith(prefix));
}

export function betaBannerDismissCookie(secure: boolean): string {
  return `${BETA_BANNER_COOKIE_NAME}=1; Path=/; Max-Age=${DISMISS_MAX_AGE_SECONDS}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
