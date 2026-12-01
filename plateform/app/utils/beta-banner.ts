// Bandeau de feedback du quiz : la fermeture est mémorisée 30 jours dans le localStorage.
// Fonctions pures (storage et now injectés) pour rester testables sans `window`.

export const BETA_BANNER_DISMISS_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const BETA_BANNER_STORAGE_KEY = "plateform.beta_banner_dismissed.quiz";

// Lecture défensive : une valeur absente ou illisible réaffiche le bandeau. Passé le TTL, la
// clé est purgée pour ne pas laisser traîner une fermeture expirée.
export function isBetaBannerDismissed(storage: Pick<Storage, "getItem" | "removeItem">, now: number = Date.now()): boolean {
  const raw = storage.getItem(BETA_BANNER_STORAGE_KEY);
  if (!raw) return false;

  const dismissedAt = Number(raw);
  if (Number.isNaN(dismissedAt) || now - dismissedAt > BETA_BANNER_DISMISS_TTL_MS) {
    storage.removeItem(BETA_BANNER_STORAGE_KEY);
    return false;
  }

  return true;
}

export function dismissBetaBanner(storage: Pick<Storage, "setItem">, now: number = Date.now()): void {
  storage.setItem(BETA_BANNER_STORAGE_KEY, String(now));
}
