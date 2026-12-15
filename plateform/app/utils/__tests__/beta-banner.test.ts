import { describe, expect, it } from "vitest";
import { betaBannerCookieName, betaBannerDismissCookie, isBetaBannerDismissed } from "../beta-banner";

describe("isBetaBannerDismissed", () => {
  it("affiche le bandeau quand aucune fermeture n'est mémorisée", () => {
    expect(isBetaBannerDismissed("", "quiz")).toBe(false);
    expect(isBetaBannerDismissed("plateform_consent=%7B%7D", "quiz")).toBe(false);
  });

  it("masque le bandeau quand son cookie de fermeture est présent", () => {
    expect(isBetaBannerDismissed(`plateform_consent=%7B%7D; ${betaBannerCookieName("quiz")}=1`, "quiz")).toBe(true);
  });

  it("garde une fermeture indépendante par page", () => {
    expect(isBetaBannerDismissed(`${betaBannerCookieName("quiz")}=1`, "results")).toBe(false);
    expect(isBetaBannerDismissed(`${betaBannerCookieName("results")}=1`, "results")).toBe(true);
  });
});

describe("betaBannerDismissCookie", () => {
  it("mémorise la fermeture 30 jours sur tout le site", () => {
    expect(betaBannerDismissCookie("quiz", false)).toBe("plateform_beta_banner_dismissed_quiz=1; Path=/; Max-Age=2592000; SameSite=Lax");
  });

  it("ajoute Secure en HTTPS", () => {
    expect(betaBannerDismissCookie("results", true)).toBe("plateform_beta_banner_dismissed_results=1; Path=/; Max-Age=2592000; SameSite=Lax; Secure");
  });
});
