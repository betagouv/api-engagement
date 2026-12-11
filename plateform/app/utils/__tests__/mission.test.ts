import type { MissionMatchItem } from "@engagement/dto";
import { describe, expect, it, vi } from "vitest";
import { API_URL } from "~/services/config";
import { buildMissionApplicationHref, formatMissionType, formatStartDate, matchResultToBrowseMission } from "../mission";

describe("formatStartDate", () => {
  it("retourne null si startAt et duration sont tous les deux null", () => {
    expect(formatStartDate(null, null)).toBeNull();
  });

  it("retourne seulement la durée si startAt est null", () => {
    expect(formatStartDate(null, 6)).toBe("6 mois");
  });

  it("retourne seulement la date si duration est null", () => {
    expect(formatStartDate("2025-09-01T00:00:00.000Z", null)).toBe("À partir du 1 septembre");
  });

  it("combine durée et date", () => {
    expect(formatStartDate("2025-09-01T00:00:00.000Z", 3)).toBe("3 mois à partir du 1 septembre");
  });
});

describe("formatMissionType", () => {
  it('retourne "Mission" si le type est null', () => {
    expect(formatMissionType(null)).toBe("Mission");
  });

  it("retourne le label correspondant", () => {
    expect(formatMissionType("benevolat")).toBe("Mission de bénévolat");
    expect(formatMissionType("volontariat_service_civique")).toBe("Mission de Service Civique");
    expect(formatMissionType("emploi")).toBe("Emploi");
    expect(formatMissionType("stage")).toBe("Stage");
  });

  it('retourne "Mission" pour un type inconnu', () => {
    expect(formatMissionType("type_inconnu")).toBe("Mission");
  });
});

describe("buildMissionApplicationHref", () => {
  const redirectUrl = `${API_URL}/r/mission/publisher?tags=featured#mission`;
  const originClickId = "638b9ddb-f1ee-4053-9173-5c652edbd6b3";
  const userScoringId = "cc37f4b5-a145-43e7-9f9b-05f6c5635341";

  it.each([undefined, userScoringId])("propage le clic d'origine avec ou sans quiz (%s)", (scoringId) => {
    const url = new URL(buildMissionApplicationHref(redirectUrl, scoringId, `other=1; apiengagement=${originClickId}; last=2`));

    expect(url.searchParams.get("origin_click_id")).toBe(originClickId);
    expect(url.searchParams.get("user_scoring_id")).toBe(scoringId ?? null);
    expect(url.searchParams.get("tags")).toBe("featured");
    expect(url.hash).toBe("#mission");
  });

  it("propage le clic d'origine même si URL.canParse est indisponible", () => {
    const compatibleUrl = Object.defineProperty(class extends URL {}, "canParse", { value: undefined });
    vi.stubGlobal("URL", compatibleUrl);
    try {
      const href = buildMissionApplicationHref(redirectUrl, userScoringId, `apiengagement=${originClickId}`);
      const params = new URL(href).searchParams;

      expect(params.get("origin_click_id")).toBe(originClickId);
      expect(params.get("user_scoring_id")).toBe(userScoringId);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("conserve un lien relatif inchangé même avec un contexte de tracking", () => {
    const relativeUrl = "/missions/mission";
    expect(buildMissionApplicationHref(relativeUrl, userScoringId, `apiengagement=${originClickId}`)).toBe(relativeUrl);
  });

  it.each(["", "apiengagement=", `other_apiengagement=${originClickId}`])("ignore un cookie absent ou vide (%s)", (cookie) => {
    expect(buildMissionApplicationHref(redirectUrl, undefined, cookie)).toBe(redirectUrl);
  });

  it("ne transmet pas le cookie à un lien direct vers l'annonceur", () => {
    const directUrl = "https://annonceur.example.com/r/mission/publisher";
    expect(buildMissionApplicationHref(directUrl, userScoringId, `apiengagement=${originClickId}`)).toBe(directUrl);
  });

  it("ajoute le user_scoring_id à l'URL trackée", () => {
    const href = buildMissionApplicationHref(redirectUrl, userScoringId);

    const params = new URL(href).searchParams;
    expect(params.get("tags")).toBe("featured");
    expect(params.get("user_scoring_id")).toBe(userScoringId);
  });

  it("conserve l'URL inchangée sans user_scoring_id", () => {
    expect(buildMissionApplicationHref(redirectUrl)).toBe(redirectUrl);
  });
});

describe("matchResultToBrowseMission", () => {
  it("conserve la valeur remote local", () => {
    const item: MissionMatchItem = {
      mission: {
        id: "mission-local",
        title: "Mission près de chez moi",
        remote: "local",
        schedule: "Quelques jours par mois",
        requirements: [],
        domain: "solidarite",
        domainOriginal: null,
        organizationName: "Organisation",
        publisherId: "publisher",
        publisherName: "Publisher",
        media: {
          photo: null,
          domainLogo: null,
          organizationLogo: null,
          publisherLogo: null,
        },
        location: {
          city: null,
          closestLat: null,
          closestLon: null,
          closestAddress: null,
          addressId: null,
          distanceKm: null,
        },
        compensation: null,
        applicationUrl: "https://example.com",
      },
      match: {
        missionScoringId: "mission-scoring",
        totalScore: 0.8,
        taxonomyScore: 0.9,
        geoScore: 0.7,
        taxonomyScores: {},
        values: [],
      },
    };

    expect(matchResultToBrowseMission(item).remote).toBe("local");
  });
});
