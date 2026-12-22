import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PUBLISHER_IDS } from "@/config";
import { prisma } from "@/db/postgres";
import { asyncTaskBus } from "@/services/async-task";
import { CURRENT_MATCHING_ENGINE_VERSION } from "@/services/matching-engine/config";
import type { MatchingEngineVersion } from "@/services/matching-engine/types";
import { statEventService } from "@/services/stat-event";
import { createTestMission, createTestPublisher } from "../../fixtures";
import { createTestApp } from "../../testApp";

const brevoMock = vi.hoisted(() => ({
  createOrUpdateContact: vi.fn(),
  sendTemplate: vi.fn(),
}));

// subscribeToNewsletter garde sa vraie logique (choix des listes) : seul l'appel Brevo du contact est mocké.
vi.mock("@/services/brevo/contact", () => ({
  createOrUpdateContact: brevoMock.createOrUpdateContact,
}));

vi.mock("@/services/brevo", async () => {
  const { subscribeToNewsletter } = await vi.importActual<typeof import("@/services/brevo/newsletter")>("@/services/brevo/newsletter");
  return {
    TEMPLATE_IDS: {
      INVITATION: 1,
      FORGOT_PASSWORD: 5,
      TTM_MISSIONS_LISTING: 0,
      TTM_MISSION_SAVED: 2,
    },
    LIST_IDS: {
      TTM_MISSIONS_LISTING: 22,
    },
    createOrUpdateContact: brevoMock.createOrUpdateContact,
    sendTemplate: brevoMock.sendTemplate,
    subscribeToNewsletter,
    default: {
      createOrUpdateContact: brevoMock.createOrUpdateContact,
      sendTemplate: brevoMock.sendTemplate,
      LIST_IDS: {
        TTM_MISSIONS_LISTING: 22,
      },
    },
  };
});

const app = createTestApp();
let apiKey: string;

const withApiKey = <T extends { set(name: string, value: string): T }>(test: T) => test.set("x-api-key", apiKey);
const postUserScoringRequest = () => withApiKey(request(app).post("/user-scoring"));
const putUserScoringRequest = (userScoringId: string) => withApiKey(request(app).put(`/user-scoring/${userScoringId}`));
const postMissionEmailRequest = () => withApiKey(request(app).post("/email/mission"));

beforeEach(async () => {
  const publisher = await createTestPublisher({ name: "User Scoring API Test Publisher" });
  apiKey = publisher.apikey!;
  brevoMock.createOrUpdateContact.mockReset();
  brevoMock.createOrUpdateContact.mockResolvedValue({ ok: true, data: { id: 1 } });
  brevoMock.sendTemplate.mockReset();
  brevoMock.sendTemplate.mockResolvedValue({ ok: true, data: { messageId: "message-id" } });
  vi.mocked(asyncTaskBus.publish).mockClear();
});

describe("POST /user-scoring", () => {
  let taxonomyAnswer: { taxonomy: string; value: string };
  let secondaryTaxonomyAnswer: { taxonomy: string; value: string };

  beforeEach(async () => {
    taxonomyAnswer = { taxonomy: "domaine", value: "social_solidarite" };
    secondaryTaxonomyAnswer = { taxonomy: "type_mission", value: "ponctuelle" };
  });

  it("should require an api key", async () => {
    const res = await request(app)
      .post("/user-scoring")
      .send({ answers: [taxonomyAnswer] });

    expect(res.status).toBe(401);
  });

  // ─── Success cases ──────────────────────────────────────────────────────────

  it("should create a user scoring with one answer (no geo)", async () => {
    const res = await postUserScoringRequest().send({ answers: [taxonomyAnswer] });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.id).toBeDefined();

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
    });
    expect(values).toHaveLength(1);
    expect(values[0].score).toBe(1.0);
    expect(values[0].taxonomyKey).toBe("domaine");
    expect(values[0].valueKey).toBe("social_solidarite");

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId: res.body.data.id },
    });
    expect(geo).toBeNull();
  });

  it("should create a user scoring with location params (lat/lon only)", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer, { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } }],
    });

    expect(res.status).toBe(201);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId: res.body.data.id },
    });
    expect(geo).not.toBeNull();
    expect(geo!.lat).toBe(48.8566);
    expect(geo!.lon).toBe(2.3522);
    expect(geo!.radiusKm).toBeNull();
  });

  it("should create a user scoring with location params including radius_km and country_code", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer, { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522, radius_km: 50, country_code: "fr" } }],
    });

    expect(res.status).toBe(201);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId: res.body.data.id },
    });
    expect(geo!.radiusKm).toBe(50);
    expect(geo!.countryCode).toBe("FR");
  });

  it("should create a user scoring with only location params", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } }],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
    });
    expect(values).toHaveLength(0);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId: res.body.data.id },
    });
    expect(geo).not.toBeNull();
    expect(geo!.lat).toBe(48.8566);
    expect(geo!.lon).toBe(2.3522);
  });

  it("should create a user scoring with multiple answers", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer, secondaryTaxonomyAnswer],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
      orderBy: [{ taxonomyKey: "asc" }, { valueKey: "asc" }],
    });
    expect(values).toHaveLength(2);
    expect(values.map((value) => `${value.taxonomyKey}.${value.valueKey}`)).toEqual(["domaine.social_solidarite", "type_mission.ponctuelle"]);
  });

  it("should create a user scoring with distinctId and missionAlertEnabled", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer],
      distinctId: "distinct-user-1",
      missionAlertEnabled: true,
    });

    expect(res.status).toBe(201);

    const userScoring = await prisma.userScoring.findUniqueOrThrow({
      where: { id: res.body.data.id },
    });
    expect(userScoring.distinctId).toBe("distinct-user-1");
    expect(userScoring.missionAlertEnabled).toBe(true);
  });

  it("should deduplicate repeated answers", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer, taxonomyAnswer],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
    });
    expect(values).toHaveLength(1);
  });

  // ─── Validation errors ──────────────────────────────────────────────────────

  it("should return 400 when answers is empty", async () => {
    const res = await postUserScoringRequest().send({ answers: [] });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when answers is missing", async () => {
    const res = await postUserScoringRequest().send({});
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should create a user scoring from tranche_age params", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "tranche_age", params: { age: 18, handicap: false } }],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
      orderBy: [{ valueKey: "asc" }],
    });
    expect(values.map((value) => `${value.taxonomyKey}.${value.valueKey}`)).toEqual(["tranche_age.entre_17_18_ans", "tranche_age.entre_18_25_ans", "dispositif.service_civique"]);
  });

  it("should persist each inferred dispositif once with a score of 1", async () => {
    const res = await postUserScoringRequest().send({
      answers: [
        { taxonomy: "tranche_age", params: { age: 18, handicap: false } },
        { taxonomy: "motivation_recherche", value: "premiere_experience" },
      ],
    });

    expect(res.status).toBe(201);
    const dispositifs = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id, taxonomyKey: "dispositif" },
      orderBy: { valueKey: "asc" },
    });
    expect(dispositifs.map(({ valueKey, score }) => ({ valueKey, score }))).toEqual([
      { valueKey: "benevolat", score: 1 },
      { valueKey: "service_civique", score: 1 },
    ]);
  });

  it("should create a user scoring with handicap tranche_age params", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "tranche_age", params: { age: 30, handicap: true } }],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
      orderBy: [{ valueKey: "asc" }],
    });
    expect(values.map((value) => `${value.taxonomyKey}.${value.valueKey}`)).toEqual([
      "tranche_age.entre_25_30_ans",
      "tranche_age.moins_31_ans_handicap",
      "dispositif.service_civique",
    ]);
  });

  it("should deduplicate direct and resolved answers", async () => {
    const res = await postUserScoringRequest().send({
      answers: [
        { taxonomy: "tranche_age", value: "entre_18_25_ans" },
        { taxonomy: "tranche_age", params: { age: 18, handicap: false } },
      ],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
    });
    expect(values).toHaveLength(3);
  });

  it("should return 400 when taxonomy is unknown", async () => {
    const res = await postUserScoringRequest().send({ answers: [{ taxonomy: "unknown", value: "sante_soins" }] });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when taxonomy value is unknown", async () => {
    const res = await postUserScoringRequest().send({ answers: [{ taxonomy: "domaine", value: "does_not_exist" }] });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when params target a taxonomy without transformer", async () => {
    const res = await postUserScoringRequest().send({ answers: [{ taxonomy: "domaine", params: { age: 18 } }] });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when tranche_age params are invalid", async () => {
    const responses = await Promise.all([
      postUserScoringRequest().send({ answers: [{ taxonomy: "tranche_age", params: { age: 121, handicap: false } }] }),
      postUserScoringRequest().send({ answers: [{ taxonomy: "tranche_age", params: { age: 18, handicap: "false" } }] }),
    ]);

    expect(responses.map((res) => res.status)).toEqual([400, 400]);
    expect(responses.every((res) => res.body.ok === false)).toBe(true);
  });

  it("should return 400 when answer has both value and params or neither", async () => {
    const responses = await Promise.all([
      postUserScoringRequest().send({ answers: [{ taxonomy: "domaine", value: "social_solidarite", params: { age: 18 } }] }),
      postUserScoringRequest().send({ answers: [{ taxonomy: "domaine" }] }),
    ]);

    expect(responses.map((res) => res.status)).toEqual([400, 400]);
    expect(responses.every((res) => res.body.ok === false)).toBe(true);
  });

  it("should create a user scoring with direct values, tranche_age and location params", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer, { taxonomy: "tranche_age", params: { age: 18, handicap: false } }, { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } }],
    });

    expect(res.status).toBe(201);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId: res.body.data.id },
    });
    expect(values).toHaveLength(4);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId: res.body.data.id },
    });
    expect(geo).not.toBeNull();
  });

  it("should return 400 when location lat is out of range", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "location", params: { lat: 999, lon: 2.3522 } }],
    });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when location lon is out of range", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "location", params: { lat: 48.8566, lon: 999 } }],
    });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when location radius_km is invalid", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "location", params: { lat: 48.8566, lon: 2.3522, radius_km: 0 } }],
    });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when location country_code is invalid", async () => {
    const res = await postUserScoringRequest().send({
      answers: [{ taxonomy: "location", params: { lat: 48.8566, lon: 2.3522, country_code: "FRA" } }],
    });
    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when location uses a value or is duplicated", async () => {
    const locationValueResponse = await postUserScoringRequest().send({ answers: [{ taxonomy: "location", value: "paris" }] });
    const duplicatedLocationResponse = await postUserScoringRequest().send({
      answers: [
        { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } },
        { taxonomy: "location", params: { lat: 45.764, lon: 4.8357 } },
      ],
    });
    const responses = [locationValueResponse, duplicatedLocationResponse];

    expect(responses.map((res) => res.status)).toEqual([400, 400]);
    expect(responses.every((res) => res.body.ok === false)).toBe(true);
  });

  it("should return 400 when top-level geo is provided", async () => {
    const res = await postUserScoringRequest().send({
      answers: [taxonomyAnswer],
      geo: { lat: 48.8566, lon: 2.3522 },
    });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });
});

describe("PUT /user-scoring/:userScoringId", () => {
  const distinctId = "distinct-user-1";
  let taxonomyAnswer: { taxonomy: string; value: string };
  let secondaryTaxonomyAnswer: { taxonomy: string; value: string };

  beforeEach(async () => {
    taxonomyAnswer = { taxonomy: "domaine", value: "social_solidarite" };
    secondaryTaxonomyAnswer = { taxonomy: "type_mission", value: "ponctuelle" };
  });

  const createUserScoring = async (
    params: {
      distinctId?: string;
      answers?: Array<{ taxonomy: string; value?: string; params?: Record<string, unknown> }>;
    } = { distinctId }
  ) => {
    const res = await postUserScoringRequest().send({ answers: params.answers ?? [taxonomyAnswer], distinctId: params.distinctId });

    expect(res.status).toBe(201);
    return res.body.data.id as string;
  };

  const createStoredMatchingResult = async (userScoringId: string, missionCount = 6, matchingEngineVersion: MatchingEngineVersion = CURRENT_MATCHING_ENGINE_VERSION) => {
    const publisher = await createTestPublisher({ name: "Matching Publisher" });
    const missionScoringIds: string[] = [];
    const missions: Array<{ id: string; title: string; city: string; organizationName: string }> = [];
    const titlePrefix = matchingEngineVersion.toUpperCase();

    for (let index = 0; index < missionCount; index++) {
      const mission = await createTestMission({
        compensationAmount: 620,
        compensationUnit: "month",
        duration: 8,
        endAt: new Date("2026-01-10T00:00:00.000Z"),
        organizationName: `Matching Organization ${index + 1}`,
        organizationClientId: `matching-organization-${index + 1}`,
        publisherId: publisher.id,
        startAt: new Date("2026-02-02T00:00:00.000Z"),
        title: `${titlePrefix} Matching Mission ${index + 1}`,
        city: `City ${index + 1}`,
      });
      const enrichment = await prisma.missionEnrichment.create({
        data: {
          missionId: mission.id,
          status: "completed",
          promptVersion: `test-${index + 1}`,
          completedAt: new Date(),
        },
      });
      const scoring = await prisma.missionScoring.create({
        data: {
          missionId: mission.id,
          missionEnrichmentId: enrichment.id,
        },
      });

      missionScoringIds.push(scoring.id);
      missions.push({ id: mission.id, title: mission.title, city: `City ${index + 1}`, organizationName: `Matching Organization ${index + 1}` });
    }

    await prisma.missionMatchingResult.create({
      data: {
        userScoringId,
        matchingEngineVersion,
        results: missionScoringIds.map((missionScoringId) => ({ missionScoringId, taxonomyScores: {} })),
      },
    });

    return { missionScoringIds, missions };
  };

  // Les emails de missions sont envoyés avec le publisher de la plateforme,
  // seul publisher autorisé à inscrire à la newsletter Brevo (subscribeToNewsletter).
  const createEmailPublisher = () => createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Email Publisher" });

  it("should require an api key to send mission emails", async () => {
    const res = await request(app)
      .post("/email/mission")
      .send({
        email: "user@example.com",
        publisherId: "publisher-id",
        missionIds: ["00000000-0000-0000-0000-000000000000"],
      });

    expect(res.status).toBe(401);
  });

  it("should replace existing answers on an existing user scoring", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, answers: [secondaryTaxonomyAnswer] });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: { user_scoring_id: userScoringId, created_count: 1, mission_alert_enabled: false },
    });

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
      orderBy: [{ taxonomyKey: "asc" }, { valueKey: "asc" }],
    });
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
    expect(values).toHaveLength(1);
    expect(values.map((value) => `${value.taxonomyKey}.${value.valueKey}`)).toEqual(["type_mission.ponctuelle"]);
  });

  it("should update missionAlertEnabled without adding answers", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, missionAlertEnabled: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: { user_scoring_id: userScoringId, created_count: 0, mission_alert_enabled: true },
    });

    const userScoring = await prisma.userScoring.findUniqueOrThrow({
      where: { id: userScoringId },
    });
    expect(userScoring.missionAlertEnabled).toBe(true);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(1);
  });

  it("should replace answers and update missionAlertEnabled in the same request", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      missionAlertEnabled: true,
      answers: [secondaryTaxonomyAnswer],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: { user_scoring_id: userScoringId, created_count: 1, mission_alert_enabled: true },
    });

    const userScoring = await prisma.userScoring.findUniqueOrThrow({
      where: { id: userScoringId },
    });
    expect(userScoring.missionAlertEnabled).toBe(true);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(1);
  });

  it("should replace all existing values with payload values and deduplicate answers", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [taxonomyAnswer, secondaryTaxonomyAnswer, secondaryTaxonomyAnswer],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.created_count).toBe(2);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
      orderBy: [{ taxonomyKey: "asc" }, { valueKey: "asc" }],
    });
    expect(values).toHaveLength(2);
  });

  it("should reject email fields on the update endpoint", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      email: "user@example.com",
    });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should queue the Brevo contact and send the matching email", async () => {
    const userScoringId = await createUserScoring();
    const matching = await createStoredMatchingResult(userScoringId);
    const emailPublisher = await createEmailPublisher();

    await putUserScoringRequest(userScoringId).send({ distinctId, missionAlertEnabled: true }).expect(200);

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: " USER@EXAMPLE.COM ",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: {
        user_scoring_id: userScoringId,
        email_sent: true,
      },
    });

    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: {
        email: "user@example.com",
        distinctId,
        userScoringId,
        missionAlertEnabled: true,
        listIds: [23],
      },
    });
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);
    const [templateId, payload] = brevoMock.sendTemplate.mock.calls[0];
    expect(templateId).toBe(0);
    expect(payload.emailTo).toEqual(["user@example.com"]);
    expect(payload.tags).toEqual(["user-scoring", "mission-matching-results"]);

    const { params } = payload;
    matching.missions.slice(0, 6).forEach((mission, index) => {
      const cardHtml = params[`mission${index + 1}`];
      expect(cardHtml).toContain(mission.title);
      expect(cardHtml).toContain(mission.city);
      expect(cardHtml).toContain(`http://localhost:4000/r/email/${mission.id}/${emailPublisher.id}?user_scoring_id=${userScoringId}`);
    });
    const contentHtml = Object.values(params).join("");
    expect(contentHtml).toContain("1 jour par semaine");
    expect(contentHtml).toContain("620\u00a0€ par mois");

    const userScoring = await prisma.userScoring.findUniqueOrThrow({
      where: { id: userScoringId },
    });
    expect(userScoring.distinctId).toBe(distinctId);
    expect("email" in userScoring).toBe(false);
  });

  it("should use the scoring's frozen matching engine snapshot for matching emails", async () => {
    const userScoringId = await createUserScoring();
    // Snapshot d'origine (ancienne version) créé en premier ; un snapshot version courante écrit plus tard
    // (ex. visite de la page avant le figement) ne doit pas être choisi à sa place : l'email suit la version figée.
    const frozenMatching = await createStoredMatchingResult(userScoringId, 1, "m1");
    const currentMatching = await createStoredMatchingResult(userScoringId, 1, CURRENT_MATCHING_ENGINE_VERSION);
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(200);
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);

    const contentHtml = Object.values(brevoMock.sendTemplate.mock.calls[0][1].params).join("");
    expect(contentHtml).toContain(frozenMatching.missions[0].title);
    expect(contentHtml).not.toContain(currentMatching.missions[0].title);
  });

  it("should send the quiz top 6 with the quiz signup source", async () => {
    const userScoringId = await createUserScoring();
    const matching = await createStoredMatchingResult(userScoringId, 7);
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
      signupSource: "quiz",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.email_sent).toBe(true);
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ signupSource: "quiz", userScoringId, listIds: [22, 23, 26] }),
    });

    const emailRequest = await prisma.statEvent.findFirstOrThrow({ where: { type: "print", source: "email", fromPublisherId: emailPublisher.id } });
    expect(emailRequest).toMatchObject({
      type: "print",
      source: "email",
      customAttributes: {
        email_event: "send_request",
        email_status: "sent",
        user_scoring_id: userScoringId,
        email_source: "quiz",
        utm_source: "brevo",
        utm_medium: "email",
        utm_content: "transac",
        utm_campaign: "ttm_missions_listing",
      },
    });
    expect(await statEventService.findStatEvents({ fromPublisherId: emailPublisher.id, type: "print" })).toEqual([]);

    const { params } = brevoMock.sendTemplate.mock.calls[0][1];
    matching.missions.slice(0, 6).forEach((mission, index) => {
      expect(params[`mission${index + 1}`]).toContain(`http://localhost:4000/r/email/${mission.id}/${emailPublisher.id}?user_scoring_id=${userScoringId}&email_source=quiz`);
      expect(params[`mission${index + 1}`]).toContain(
        `utm_source=brevo&utm_medium=email&utm_content=transac&utm_campaign=ttm_missions_listing&email_link=carte-mission-${index + 1}`
      );
    });
    expect(params.mission7).toBeUndefined();
    const { resultUrl } = params;
    expect(resultUrl).toBe(`http://localhost:3005/results/${userScoringId}?utm_source=brevo&utm_medium=email&utm_content=transac&utm_campaign=ttm_missions_listing`);
  });

  it("should send the quiz answers and the searched city with the selection", async () => {
    const userScoringId = await createUserScoring({
      distinctId,
      answers: [
        { taxonomy: "location", params: { lat: 45.18, lon: 5.72, label: "5 Place Victor Hugo 38000 Grenoble", city: "Grenoble" } },
        { taxonomy: "motivation_recherche", value: "agir_pour_une_cause" },
        { taxonomy: "rythme", value: "ponctuelle_journee" },
        { taxonomy: "domaine_engagement", value: "numerique" },
      ],
    });
    await createStoredMatchingResult(userScoringId, 2);
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({ distinctId, email: "user@example.com", publisherId: emailPublisher.id, userScoringId, signupSource: "quiz" });

    expect(res.status).toBe(200);
    const { params } = brevoMock.sendTemplate.mock.calls[0][1];
    expect(params.city).toBe("Grenoble");
    expect(params.missionCount).toBe(2);
    expect(params.answersHtml).toContain("Tu nous as dit :");
    expect(params.answersHtml).toContain("Rechercher des missions à 5 Place Victor Hugo 38000 Grenoble");
    expect(params.answersHtml).not.toContain("“Je veux aider une cause qui me tient à cœur”");
    expect(params.answersHtml).toContain("“Une mission ponctuelle, sur une journée”");
    expect(params.answersHtml).toContain("“Numérique”");
  });

  it("should reject an unknown signup source", async () => {
    const userScoringId = await createUserScoring();
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
      signupSource: "footer",
    });

    expect(res.status).toBe(400);
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should send matching email with the city from the matched mission address", async () => {
    const userScoringId = await createUserScoring();
    const publisher = await createTestPublisher({ name: "Matching Publisher" });
    const emailPublisher = await createEmailPublisher();
    const mission = await createTestMission({
      compensationAmount: 620,
      compensationUnit: "month",
      duration: 8,
      endAt: new Date("2026-01-10T00:00:00.000Z"),
      organizationName: "Multi Address Organization",
      organizationClientId: "multi-address-organization",
      publisherId: publisher.id,
      startAt: new Date("2026-02-02T00:00:00.000Z"),
      title: "Multi Address Mission",
      addresses: [
        {
          city: "Oldest City",
          country: "France",
          location: { lat: 48.8566, lon: 2.3522 },
        },
        {
          city: "Matched City",
          country: "France",
          location: { lat: 45.764, lon: 4.8357 },
        },
      ],
    });
    const addresses = await prisma.missionAddress.findMany({ where: { missionId: mission.id } });
    const matchedAddress = addresses.find((address) => address.city === "Matched City");
    if (!matchedAddress) {
      throw new Error("Expected matched address to be created");
    }

    const enrichment = await prisma.missionEnrichment.create({
      data: {
        missionId: mission.id,
        status: "completed",
        promptVersion: "test-matched-address",
        completedAt: new Date(),
      },
    });
    const scoring = await prisma.missionScoring.create({
      data: {
        missionId: mission.id,
        missionEnrichmentId: enrichment.id,
      },
    });
    await prisma.missionMatchingResult.create({
      data: {
        userScoringId,
        matchingEngineVersion: CURRENT_MATCHING_ENGINE_VERSION,
        results: [{ missionScoringId: scoring.id, missionAddressId: matchedAddress.id, taxonomyScores: {} }],
      },
    });

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(200);
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);
    expect(brevoMock.sendTemplate.mock.calls[0][1].params.mission1).toContain("Matched City");
  });

  it("should send mission emails without user scoring when missionIds are provided", async () => {
    const publisher = await createTestPublisher({ name: "Single Mission Publisher" });
    const emailPublisher = await createEmailPublisher();
    const mission = await createTestMission({
      compensationAmount: 620,
      compensationUnit: "month",
      duration: 8,
      endAt: new Date("2026-01-10T00:00:00.000Z"),
      organizationName: "Single Mission Organization",
      organizationClientId: "single-mission-organization",
      publisherId: publisher.id,
      startAt: new Date("2026-02-02T00:00:00.000Z"),
      title: "Single Mission",
      city: "Paris",
    });

    const res = await postMissionEmailRequest().send({
      email: "user@example.com",
      publisherId: emailPublisher.id,
      missionIds: [mission.id],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: {
        email_sent: true,
      },
    });

    expect(asyncTaskBus.publish).not.toHaveBeenCalledWith(expect.objectContaining({ type: "brevo.contact-sync" }));
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);
    const [templateId, payload] = brevoMock.sendTemplate.mock.calls[0];
    expect(templateId).toBe(2);
    expect(payload.emailTo).toEqual(["user@example.com"]);
    expect(payload.tags).toEqual(["mission-saved"]);

    const { contentHtml, missionUrl } = payload.params;
    expect(contentHtml).toContain(mission.title);
    expect(contentHtml).toContain("Paris");
    expect(contentHtml).toContain("1 jour par semaine");
    expect(contentHtml).toContain("620\u00a0€ par mois");
    expect(contentHtml).not.toContain("Détails");
    expect(contentHtml).toContain(
      `http://localhost:4000/r/email/${mission.id}/${emailPublisher.id}?utm_source=brevo&utm_medium=email&utm_content=transac&utm_campaign=ttm_mission_saved&email_link=carte-mission"`
    );
    expect(missionUrl).toBe(
      `http://localhost:4000/r/email/${mission.id}/${emailPublisher.id}?utm_source=brevo&utm_medium=email&utm_content=transac&utm_campaign=ttm_mission_saved&email_link=bouton-voir-mission`
    );
    expect(contentHtml).toContain(`<a href="${missionUrl}"`);
  });

  it("should queue a saved mission contact without user scoring", async () => {
    const publisher = await createTestPublisher({ name: "Saved Mission Publisher" });
    const emailPublisher = await createEmailPublisher();
    const mission = await createTestMission({ publisherId: publisher.id, title: "Saved Mission" });

    const res = await postMissionEmailRequest().send({
      email: "user@example.com",
      publisherId: emailPublisher.id,
      missionIds: [mission.id],
      signupSource: "save_mission",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.email_sent).toBe(true);
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ listIds: [22, 23, 26], signupSource: "save_mission" }),
    });
    expect(brevoMock.sendTemplate.mock.calls[0][1].params.missionUrl).toBe(
      `http://localhost:4000/r/email/${mission.id}/${emailPublisher.id}?email_source=save_mission&utm_source=brevo&utm_medium=email&utm_content=transac&utm_campaign=ttm_mission_saved&email_link=bouton-voir-mission`
    );
    const emailRequest = await prisma.statEvent.findFirstOrThrow({ where: { type: "print", source: "email", fromPublisherId: emailPublisher.id } });
    expect(emailRequest.customAttributes).toMatchObject({
      email_event: "send_request",
      email_status: "sent",
      email_source: "save_mission",
      utm_campaign: "ttm_mission_saved",
    });
  });

  it("should queue a mission detail contact with the same lists as a saved mission", async () => {
    const publisher = await createTestPublisher({ name: "Mission Detail Publisher" });
    const emailPublisher = await createEmailPublisher();
    const mission = await createTestMission({ publisherId: publisher.id, title: "Mission Detail" });

    const res = await postMissionEmailRequest().send({
      email: "user@example.com",
      publisherId: emailPublisher.id,
      missionIds: [mission.id],
      signupSource: "mission_detail",
    });

    expect(res.status).toBe(200);
    expect(res.body.data.email_sent).toBe(true);
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ listIds: [22, 23, 26], signupSource: "mission_detail" }),
    });
  });

  it("should skip mission email when missionIds are not found", async () => {
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      email: "user@example.com",
      publisherId: emailPublisher.id,
      missionIds: ["00000000-0000-0000-0000-000000000000"],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: {
        email_sent: false,
        email_skip_reason: "MISSION_NOT_FOUND",
      },
    });
    expect(asyncTaskBus.publish).not.toHaveBeenCalledWith(expect.objectContaining({ type: "brevo.contact-sync" }));
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should skip matching email when no matching result is stored", async () => {
    const userScoringId = await createUserScoring();
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: {
        user_scoring_id: userScoringId,
        email_sent: false,
        email_skip_reason: "NO_MATCHING_RESULT",
      },
    });
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ userScoringId }),
    });
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should return 403 when sending an email with an invalid distinctId", async () => {
    const userScoringId = await createUserScoring();
    await createStoredMatchingResult(userScoringId);
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({
      distinctId: "another-distinct-user",
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
    expect(asyncTaskBus.publish).not.toHaveBeenCalledWith(expect.objectContaining({ type: "brevo.contact-sync" }));
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should still send the mission email without calling the Brevo contacts API if publication fails", async () => {
    const userScoringId = await createUserScoring();
    await createStoredMatchingResult(userScoringId);
    const emailPublisher = await createEmailPublisher();
    vi.mocked(asyncTaskBus.publish).mockRejectedValueOnce(new Error("queue unavailable"));

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: {
        user_scoring_id: userScoringId,
        email_sent: true,
      },
    });
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ userScoringId }),
    });
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);

    const userScoring = await prisma.userScoring.findUniqueOrThrow({ where: { id: userScoringId } });
    expect(userScoring.distinctId).toBe(distinctId);
  });

  it("should return 502 when Brevo transactional email fails", async () => {
    const userScoringId = await createUserScoring();
    await createStoredMatchingResult(userScoringId);
    const emailPublisher = await createEmailPublisher();
    brevoMock.sendTemplate.mockResolvedValueOnce({ ok: false, data: { message: "template failed" } });

    const res = await postMissionEmailRequest().send({
      distinctId,
      email: "user@example.com",
      publisherId: emailPublisher.id,
      userScoringId,
    });

    expect(res.status).toBe(502);
    expect(res.body).toMatchObject({
      ok: false,
      code: "EMAIL_SEND_FAILED",
      data: {
        user_scoring_id: userScoringId,
        email_sent: false,
      },
    });
    expect(asyncTaskBus.publish).toHaveBeenCalledWith({
      type: "brevo.contact-sync",
      payload: expect.objectContaining({ userScoringId }),
    });
    expect(brevoMock.sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("should replace existing values for a direct taxonomy", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "domaine", value: "sante_soins" }],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.created_count).toBe(1);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(1);
    expect(values[0].taxonomyKey).toBe("domaine");
    expect(values[0].valueKey).toBe("sante_soins");
  });

  it("should replace existing values with resolved tranche_age answers", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "tranche_age", params: { age: 18, handicap: false } }],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.created_count).toBe(3);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(3);
  });

  it("should replace existing tranche_age values when age changes", async () => {
    const userScoringId = await createUserScoring();

    const firstRes = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "tranche_age", params: { age: 18, handicap: false } }],
    });
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.data.created_count).toBe(3);

    const secondRes = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "tranche_age", params: { age: 70, handicap: false } }],
    });

    expect(secondRes.status).toBe(200);
    expect(secondRes.body.data.created_count).toBe(1);

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
      orderBy: [{ taxonomyKey: "asc" }, { valueKey: "asc" }],
    });
    expect(values.map((value) => `${value.taxonomyKey}.${value.valueKey}`)).toEqual(["tranche_age.entre_68_72_ans"]);
  });

  it("should delete existing geo when answers do not include location", async () => {
    const userScoringId = await createUserScoring({
      distinctId,
      answers: [taxonomyAnswer, { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } }],
    });

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [secondaryTaxonomyAnswer],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.created_count).toBe(1);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId },
    });
    expect(geo).toBeNull();
  });

  it("should keep existing geo when update does not include answers", async () => {
    const userScoringId = await createUserScoring({
      distinctId,
      answers: [taxonomyAnswer, { taxonomy: "location", params: { lat: 48.8566, lon: 2.3522 } }],
    });

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, missionAlertEnabled: true });

    expect(res.status).toBe(200);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId },
    });
    expect(geo).not.toBeNull();
    expect(geo!.lat).toBe(48.8566);
    expect(geo!.lon).toBe(2.3522);
  });

  it("should update geo from location params", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "location", params: { lat: 48.8566, lon: 2.3522, radius_km: 25, country_code: "FR" } }],
    });

    expect(res.status).toBe(200);
    expect(res.body.data.created_count).toBe(0);

    const geo = await prisma.userScoringGeo.findUnique({
      where: { userScoringId },
    });
    expect(geo).not.toBeNull();
    expect(geo!.lat).toBe(48.8566);
    expect(geo!.lon).toBe(2.3522);
    expect(geo!.radiusKm).toBe(25);
    expect(geo!.countryCode).toBe("FR");

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(0);
  });

  it("should accept an update with only location params", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({
      distinctId,
      answers: [{ taxonomy: "location", params: { lat: 45.764, lon: 4.8357 } }],
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      data: { user_scoring_id: userScoringId, created_count: 0, mission_alert_enabled: false },
    });
  });

  it("should return 400 when added answers are invalid", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, answers: [{ taxonomy: "domaine", value: "does_not_exist" }] });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when no update field is provided", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when email is invalid", async () => {
    const emailPublisher = await createEmailPublisher();

    const res = await postMissionEmailRequest().send({ email: "not-an-email", publisherId: emailPublisher.id, missionIds: ["00000000-0000-0000-0000-000000000000"] });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();
  });

  it("should return 400 when top-level geo is provided on update", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, geo: { lat: 48.8566, lon: 2.3522 } });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when distinctId is missing", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ answers: [secondaryTaxonomyAnswer] });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 403 when distinctId does not match the user scoring", async () => {
    const userScoringId = await createUserScoring();

    const res = await putUserScoringRequest(userScoringId).send({ distinctId: "another-distinct-user", answers: [secondaryTaxonomyAnswer] });

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
    expect(brevoMock.sendTemplate).not.toHaveBeenCalled();

    const values = await prisma.userScoringValue.findMany({
      where: { userScoringId },
    });
    expect(values).toHaveLength(1);
  });

  it("should return 403 when user scoring has no distinctId", async () => {
    const userScoringId = await createUserScoring({ distinctId: undefined });

    const res = await putUserScoringRequest(userScoringId).send({ distinctId, answers: [secondaryTaxonomyAnswer] });

    expect(res.status).toBe(403);
    expect(res.body.ok).toBe(false);
  });

  it("should return 400 when userScoringId is not a uuid", async () => {
    const res = await putUserScoringRequest("not-a-uuid").send({ distinctId, answers: [taxonomyAnswer] });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
  });

  it("should return 404 when user scoring does not exist", async () => {
    const res = await putUserScoringRequest("00000000-0000-4000-8000-000000000000").send({ distinctId, answers: [taxonomyAnswer] });

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
  });
});

describe("POST /newsletter", () => {
  it("should subscribe a results banner contact to the newsletter and future recommendations lists", async () => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });
    const userScoringId = "00000000-0000-4000-8000-000000000000";

    const res = await request(app)
      .post("/newsletter")
      .set("x-api-key", plateformPublisher.apikey!)
      .send({ email: "user@example.com", distinctId: "distinct-id", userScoringId, signupSource: "result_list" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, data: { subscribed: true } });
    expect(brevoMock.createOrUpdateContact).toHaveBeenCalledWith({
      email: "user@example.com",
      distinctId: "distinct-id",
      userScoringId,
      missionAlertEnabled: false,
      listIds: [23, 26],
      signupSource: "result_list",
    });
  });

  it("should subscribe a police landing contact to the newsletter and future recommendations lists", async () => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });

    const res = await request(app)
      .post("/newsletter")
      .set("x-api-key", plateformPublisher.apikey!)
      .send({ email: "user@example.com", signupSource: "landing_page_reengagement_police_nationale" });

    expect(res.status).toBe(200);
    expect(brevoMock.createOrUpdateContact).toHaveBeenCalledWith(expect.objectContaining({ listIds: [23, 26], signupSource: "landing_page_reengagement_police_nationale" }));
  });

  it.each([
    [undefined, [23]],
    ["newsletter", [23]],
    ["newsletter_et_recommandations", [23, 26]],
  ])("should subscribe a CMS page contact to the lists chosen by the page (%s)", async (newsletterLists, listIds) => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });

    const res = await request(app)
      .post("/newsletter")
      .set("x-api-key", plateformPublisher.apikey!)
      .send({ email: "user@example.com", signupSource: "cms_engagement_securite", newsletterLists });

    expect(res.status).toBe(200);
    expect(brevoMock.createOrUpdateContact).toHaveBeenCalledWith(expect.objectContaining({ listIds, signupSource: "cms_engagement_securite" }));
  });

  it.each(["accompagnateurs", [27]])("should reject an unknown list choice (%s)", async (newsletterLists) => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });

    const res = await request(app).post("/newsletter").set("x-api-key", plateformPublisher.apikey!).send({ email: "user@example.com", newsletterLists });

    expect(res.status).toBe(400);
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
  });

  it.each(["unknown_source", "cms_", "cms_Bad Source", "landing_chacun_pour_tous", `cms_${"a".repeat(81)}`])("should reject the invalid source %s", async (signupSource) => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });

    const res = await request(app).post("/newsletter").set("x-api-key", plateformPublisher.apikey!).send({ email: "user@example.com", signupSource });

    expect(res.status).toBe(400);
    expect(brevoMock.createOrUpdateContact).not.toHaveBeenCalled();
  });

  it("should subscribe a newsletter block contact to the newsletter list only", async () => {
    const plateformPublisher = await createTestPublisher({ id: PUBLISHER_IDS.PLATEFORME_ENGAGEMENT, name: "Plateform Publisher" });

    const res = await request(app).post("/newsletter").set("x-api-key", plateformPublisher.apikey!).send({ email: "user@example.com", signupSource: "home_newsletter" });

    expect(res.status).toBe(200);
    expect(brevoMock.createOrUpdateContact).toHaveBeenCalledWith(expect.objectContaining({ listIds: [23], signupSource: "home_newsletter" }));
  });
});
