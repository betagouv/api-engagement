import { describe, expect, it } from "vitest";
import { BETA_BANNER_COOKIE_NAME, betaBannerDismissCookie, isBetaBannerDismissed } from "../beta-banner";

describe("isBetaBannerDismissed", () => {
  it("affiche le bandeau quand aucune fermeture n'est mémorisée", () => {
    expect(isBetaBannerDismissed("")).toBe(false);
    expect(isBetaBannerDismissed("plateform_consent=%7B%7D")).toBe(false);
  });

  it("masque le bandeau quand son cookie de fermeture est présent", () => {
    expect(isBetaBannerDismissed(`plateform_consent=%7B%7D; ${BETA_BANNER_COOKIE_NAME}=1`)).toBe(true);
  });
});

describe("betaBannerDismissCookie", () => {
  it("mémorise la fermeture 30 jours sur tout le site", () => {
    expect(betaBannerDismissCookie(false)).toBe("plateform_beta_banner_dismissed_quiz=1; Path=/; Max-Age=2592000; SameSite=Lax");
  });

  it("ajoute Secure en HTTPS", () => {
    expect(betaBannerDismissCookie(true)).toBe("plateform_beta_banner_dismissed_quiz=1; Path=/; Max-Age=2592000; SameSite=Lax; Secure");
  });
});
