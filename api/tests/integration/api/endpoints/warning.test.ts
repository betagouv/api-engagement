import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sendTemplate = vi.hoisted(() => {
  process.env.ALERTS_WEBHOOK_TOKEN = "test-alerts-token";
  process.env.SLACK_SIGNING_SECRET = "test-signing-secret";
  process.env.INBOUND_EMAIL_DOMAIN = "api-engagement.example.com";
  process.env.RATE_LIMIT_DISABLED = "true";
  return vi.fn().mockResolvedValue({ ok: true });
});
const postMessage = vi.hoisted(() => vi.fn().mockResolvedValue({ ok: true }));
const captureMessage = vi.hoisted(() => vi.fn());
vi.mock("@/error", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/error")>()), captureMessage }));
vi.mock("@/services/slack", () => ({ postMessage, updateMessage: vi.fn().mockResolvedValue({ ok: true }), respondEphemeral: vi.fn() }));
vi.mock("@/services/brevo/email", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/services/brevo/email")>();
  return { ...original, sendTemplate, TEMPLATE_IDS: { ...original.TEMPLATE_IDS, WARNING_RESOLUTION: 999 } };
});

import { prisma } from "@/db/postgres";
import { alertReplyAddress } from "@/services/alerts/reply";
import { TEMPLATE_IDS } from "@/services/brevo/email";
import { userService } from "@/services/user";
import { warningService } from "@/services/warning";
import { warningCommentService } from "@/services/warning-comment";
import { createTestPublisher } from "../../../fixtures";
import { createTestUser } from "../../../fixtures/user";
import { createTestApp } from "../../../testApp";

const app = createTestApp();
const TYPE = "TRACKING_WARNING";

// Payload d'un canal webhook d'alerte Metabase (format documenté, graphique `visualization` omis)
const metabasePayload = (cols: unknown[], rows: unknown[][], questionId = 108) => ({
  type: "alert",
  alert_id: 12,
  alert_creator_id: 3,
  alert_creator_name: "Valentin",
  data: {
    type: "question",
    question_id: questionId,
    question_name: "Arrêt de tracking des candidatures",
    question_url: "https://metabase.example/question/108",
    raw_data: { cols, rows },
  },
  sent_at: "2026-10-20T08:00:00Z",
});
const post = (body: unknown, token = "test-alerts-token") =>
  request(app)
    .post("/warning/webhook/metabase")
    .set("Authorization", `Bearer ${token}`)
    .send(body as object);

type TestAlert = { type: string; publisherId: string; title?: string; description?: string; procedureUrl?: string; itemId?: string; itemLabel?: string };
const webhook = (alerts: TestAlert[], token?: string) =>
  post(
    metabasePayload(
      ["publisher_id", "type", "title", "description", "procedure_url", "item_id", "item_label"],
      alerts.map((a) => [a.publisherId, a.type, a.title ?? null, a.description ?? null, a.procedureUrl ?? null, a.itemId ?? null, a.itemLabel ?? null])
    ),
    token
  );

describe("Warning alerting", () => {
  let publisherId: string;
  let deploymentUser: Awaited<ReturnType<typeof createTestUser>>;

  beforeEach(async () => {
    sendTemplate.mockClear();
    postMessage.mockClear();
    deploymentUser = await createTestUser({ role: "admin" });
    const publisher = await createTestPublisher({ isAnnonceur: true, deploymentUserId: deploymentUser.user.id });
    publisherId = publisher.id;
  });

  it("rejects the webhook without a valid token", async () => {
    const res = await webhook([{ type: TYPE, publisherId }], "wrong");
    expect(res.status).toBe(401);
    expect(sendTemplate).not.toHaveBeenCalled();
  });

  it("resolves only the matching alerts whose last occurrence has not changed", async () => {
    const lastOccurrenceAt = new Date(Date.now() - 4.5 * 24 * 60 * 60 * 1000);
    const resolve = (rows: unknown[][]) => post(metabasePayload(["warning_id", "publisher_id", "type", "item_id", "last_occurrence_at"], rows, 6916));
    const alerts = await Promise.all(
      (["TODO", "IN_PROGRESS", "IGNORED"] as const).map(async (status, index) => {
        const alert = await warningService.createWarning({ type: TYPE, publisherId, status, itemId: index ? `item-${index}` : undefined, source: "metabase" });
        await prisma.warningOccurrence.updateMany({ where: { warningId: alert.id }, data: { createdAt: lastOccurrenceAt } });
        return alert;
      })
    );
    const rows = alerts.map((alert) => [alert.id, publisherId, TYPE, alert.itemId, lastOccurrenceAt.toISOString()]);
    expect((await resolve([[...rows[1].slice(0, 3), null, lastOccurrenceAt.toISOString()]])).body.data).toMatchObject({ resolved: 0 });

    await webhook([{ type: TYPE, publisherId, itemId: alerts[1].itemId! }]);
    sendTemplate.mockClear();
    expect((await resolve(rows)).body.data).toMatchObject({ received: 3, resolved: 2, skipped: 1 });
    expect((await resolve(rows)).body.data).toMatchObject({ resolved: 0, skipped: 3 });
    expect(await warningService.findWarningById(alerts[1].id)).toMatchObject({ status: "IN_PROGRESS" });
    const closed = await warningService.findWarningById(alerts[0].id);
    expect(closed).toMatchObject({ status: "RESOLVED", resolutionSource: "automatic", resolvedAt: expect.any(Date) });
    expect(await warningCommentService.findComments(alerts[0].id)).toMatchObject([{ author: null, body: "Fermée automatiquement : plus détectée depuis 4 jours" }]);
    expect(await warningService.findWarningById(alerts[2].id)).toMatchObject({ status: "RESOLVED", ignoredAt: null });
    expect(sendTemplate).not.toHaveBeenCalled();

    expect((await webhook([{ type: TYPE, publisherId }])).body.data).toMatchObject({ created: 1 });
    expect((await resolve(rows)).body.data).toMatchObject({ resolved: 0 });
    const reopened = await warningService.findOneWarning({ open: true, publisherId, type: TYPE, itemId: null });
    expect(reopened).toMatchObject({ status: "TODO", resolutionSource: null });
    expect(reopened?.id).not.toBe(alerts[0].id);
  });

  it("rejects invalid rows from the resolution card without ingesting them as alerts", async () => {
    const res = await post(metabasePayload(["publisher_id", "type"], [[publisherId, TYPE]], 6916));
    expect(res.status).toBe(400);
    expect(await warningService.findWarnings({ publisherId })).toEqual([]);
  });

  it.each([true, false])("attempts the closure email only once even on replay (Brevo ok: %s)", async (ok) => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, source: "metabase", assigneeIds: [deploymentUser.user.id] });
    const lastOccurrenceAt = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
    await prisma.warningOccurrence.updateMany({ where: { warningId: alert.id }, data: { createdAt: lastOccurrenceAt } });
    const payload = metabasePayload(
      ["warning_id", "publisher_id", "type", "item_id", "last_occurrence_at"],
      [[alert.id, publisherId, TYPE, null, lastOccurrenceAt.toISOString()]],
      6916
    );

    sendTemplate.mockResolvedValueOnce({ ok });
    expect((await post(payload)).body.data).toMatchObject({ resolved: 1 });
    expect(sendTemplate).toHaveBeenCalledExactlyOnceWith(
      TEMPLATE_IDS.WARNING_RESOLUTION,
      expect.objectContaining({
        emailTo: [deploymentUser.user.email],
        subject: expect.stringContaining("Alerte résolue"),
        params: expect.objectContaining({
          itemSuffix: "",
          createdAtLabel: expect.any(String),
          lastOccurrenceAtLabel: expect.any(String),
          daysSinceLastOccurrenceLabel: "4 jours",
        }),
      })
    );
    expect((await post(payload)).body.data).toMatchObject({ resolved: 0 });
    expect(sendTemplate).toHaveBeenCalledTimes(1);

    expect(await warningService.findWarningById(alert.id)).toMatchObject({ status: "RESOLVED", resolutionSource: "automatic" });
  });

  it("creates a fresh alert when the previous one is resolved during ingestion", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, source: "metabase" });
    const lastOccurrenceAt = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000);
    await prisma.warningOccurrence.updateMany({ where: { warningId: alert.id }, data: { createdAt: lastOccurrenceAt } });
    const findOneWarning = warningService.findOneWarning;
    const lookup = vi.spyOn(warningService, "findOneWarning").mockImplementationOnce(async (params) => {
      const open = await findOneWarning(params);
      await warningService.resolveAutomatically({ id: alert.id, publisherId, type: TYPE, itemId: null }, lastOccurrenceAt);
      return open;
    });
    try {
      expect((await webhook([{ type: TYPE, publisherId }])).body.data).toMatchObject({ created: 1, notified: 1 });
      expect(await warningService.findWarningById(alert.id)).toMatchObject({ status: "RESOLVED", occurrences: 1 });
    } finally {
      lookup.mockRestore();
    }
  });

  it("creates the alert, assigns the deployment user and notifies once", async () => {
    const first = await webhook([{ type: TYPE, publisherId, title: "Plus de candidatures", procedureUrl: "https://notion.so/proc" }]);
    expect(first.body.data).toMatchObject({ created: 1, updated: 0, unknownPublishers: [], unassigned: [] });

    const [warning] = await warningService.findWarnings({ publisherId });
    expect(warning).toMatchObject({ status: "TODO", occurrences: 1, procedureUrl: "https://notion.so/proc" });
    expect(warning.assignees.map((a) => a.id)).toEqual([deploymentUser.user.id]);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
    expect(sendTemplate.mock.calls[0][0]).toBe(TEMPLATE_IDS.WARNING_ALERT);
    expect(sendTemplate.mock.calls[0][1].subject).toBe("[Alerte] " + warning.publisherName + " : Plus de candidatures");

    const second = await webhook([{ type: TYPE, publisherId }]);
    expect(second.body.data).toMatchObject({ created: 0, updated: 1, unknownPublishers: [], unassigned: [] });
    expect((await warningService.findWarnings({ publisherId }))[0]?.occurrences).toBe(2);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("posts the alert once on Slack, mentioning the deployment user when linked", async () => {
    await userService.updateUser(deploymentUser.user.id, { slackUserId: "U123ABC" });
    await webhook([{ type: TYPE, publisherId, title: "Plus de candidatures" }]);
    await webhook([{ type: TYPE, publisherId }]);

    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(postMessage.mock.calls[0][0].blocks)).toContain("<@U123ABC>");
    expect(postMessage.mock.calls[0][0].text).toContain("Plus de candidatures");
    expect(JSON.stringify(postMessage.mock.calls[0][0].blocks)).toContain("alert_status:RESOLVED");
  });

  it("falls back to the first name when the deployment user has no Slack id, and keeps the mail if Slack fails", async () => {
    postMessage.mockResolvedValueOnce({ ok: false, error: "channel_not_found" });
    const res = await webhook([{ type: TYPE, publisherId }]);

    expect(res.body.data).toMatchObject({ notified: 1, notificationFailed: 0 });
    expect(JSON.stringify(postMessage.mock.calls[0][0].blocks)).toContain(deploymentUser.user.firstname);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("escapes the fallback first name so it cannot trigger a Slack mention", async () => {
    await userService.updateUser(deploymentUser.user.id, { firstname: "<!here>" });
    await webhook([{ type: TYPE, publisherId }]);

    const text = JSON.stringify(postMessage.mock.calls[0][0].blocks);
    expect(text).toContain("&lt;!here&gt;");
    expect(text).not.toContain("<!here>");
  });

  it("truncates long titles and descriptions to fit Slack section limits", async () => {
    await webhook([{ type: TYPE, publisherId, title: "T".repeat(5000), description: "D".repeat(10000) }]);

    const blocks = postMessage.mock.calls[0][0].blocks as { type: string; text?: { text: string }; fields?: { text: string }[] }[];
    const section = blocks.find((b) => b.type === "section")!;
    expect(section.text!.text.length).toBeLessThanOrEqual(3000);
    expect(section.text!.text).toContain("…");
    expect(blocks.find((b) => b.type === "header")!.text!.text.length).toBeLessThanOrEqual(150);
    expect(section.fields!.every((f) => f.text.length <= 2000)).toBe(true);
  });

  it("reports alerts created without a deployment user and notifies nobody", async () => {
    const orphan = await createTestPublisher({ isAnnonceur: true });
    const res = await webhook([{ type: TYPE, publisherId: orphan.id }]);

    expect(res.body.data).toMatchObject({ created: 1, unassigned: [{ publisherId: orphan.id, publisherName: orphan.name }] });
    expect(sendTemplate).not.toHaveBeenCalled();
    expect((await warningService.findWarnings({ publisherId: orphan.id }))[0].assignees).toEqual([]);

    // Rejeu : toujours sans chargé de déploiement, donc toujours signalée
    expect((await webhook([{ type: TYPE, publisherId: orphan.id }])).body.data).toMatchObject({ created: 0, updated: 1, unassigned: [{ publisherId: orphan.id }] });

    // Un chargé de déploiement est ensuite désigné : le prochain webhook l'assigne et le notifie
    await prisma.publisher.update({ where: { id: orphan.id }, data: { deploymentUserId: deploymentUser.user.id } });
    const res2 = await webhook([{ type: TYPE, publisherId: orphan.id }]);
    expect(res2.body.data).toMatchObject({ updated: 1, notified: 1, unassigned: [] });
    expect(sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("retries the notification on the next webhook when the email failed", async () => {
    sendTemplate.mockResolvedValueOnce({ ok: false });
    const first = await webhook([{ type: TYPE, publisherId }]);
    expect(first.body.data).toMatchObject({ created: 1, notified: 0, notificationFailed: 1 });
    expect((await warningService.findWarnings({ publisherId }))[0].notifiedAt).toBeNull();

    const second = await webhook([{ type: TYPE, publisherId }]);
    expect(second.body.data).toMatchObject({ created: 0, updated: 1, notified: 1, notificationFailed: 0 });
    expect((await warningService.findWarnings({ publisherId }))[0].notifiedAt).not.toBeNull();
    expect(sendTemplate).toHaveBeenCalledTimes(2);
  });

  it("creates a single alert and mail for concurrent webhooks", async () => {
    await Promise.all(Array.from({ length: 5 }, () => webhook([{ type: TYPE, publisherId }])));
    const warnings = await warningService.findWarnings({ publisherId });
    expect(warnings).toHaveLength(1);
    expect(warnings[0].occurrences).toBe(5);
    expect(sendTemplate).toHaveBeenCalledTimes(1);
  });

  it("rejects an unknown alert type and a non-https procedure_url", async () => {
    expect((await webhook([{ type: "MADE_UP", publisherId }])).status).toBe(400);
    expect((await webhook([{ type: TYPE, publisherId, procedureUrl: "javascript:alert(1)" }])).status).toBe(400);
  });

  it("reports unknown publishers", async () => {
    const res = await webhook([{ type: TYPE, publisherId: "does-not-exist" }]);
    expect(res.body.data).toMatchObject({ created: 0, updated: 0, unknownPublishers: ["does-not-exist"], unassigned: [] });
  });

  describe("Metabase payload", () => {
    it("creates one alert per row with the optional columns, and ignores rows without publisher_id", async () => {
      const res = await post(
        metabasePayload(
          ["PUBLISHER_ID", "title", "Description", "procedure_url", "annonceur"],
          [
            [publisherId, "Plus de candidature", "0 candidature sur 14 jours", "https://notion.so/proc", "Adie"],
            [null, "ligne sans annonceur", null, null, "Inconnu"],
          ]
        )
      );
      expect(res.body.data).toMatchObject({ created: 1, updated: 0, unknownPublishers: [], unassigned: [], received: 2 });

      const [warning] = await warningService.findWarnings({ publisherId });
      expect(warning).toMatchObject({ type: "TRACKING_WARNING", title: "Plus de candidature", description: "0 candidature sur 14 jours", procedureUrl: "https://notion.so/proc" });
      expect(sendTemplate).toHaveBeenCalledTimes(1);
    });

    it("accepts columns described as objects and an explicit type, and deduplicates on replay", async () => {
      const payload = metabasePayload([{ name: "publisher_id" }, { name: "type" }], [[publisherId, "ERROR_WARNING"]]);
      expect((await post(payload)).body.data).toMatchObject({ created: 1, updated: 0 });
      expect((await post(payload)).body.data).toMatchObject({ created: 0, updated: 1 });
      expect(sendTemplate).toHaveBeenCalledTimes(1);
    });

    it("returns 404 for an unknown alert source", async () => {
      const res = await request(app).post("/warning/webhook/unknown").set("Authorization", "Bearer test-alerts-token").send({});
      expect(res.status).toBe(404);
    });

    it("rejects a payload that is not an alert, or whose procedure_url is invalid", async () => {
      expect((await post({ type: "something-else" })).status).toBe(400);
      expect((await post(metabasePayload(["publisher_id", "procedure_url"], [[publisherId, "pas une url"]]))).status).toBe(400);
    });
  });

  describe("repeated and recurring alerts", () => {
    it("deduplicates repeated alerts into a single open alert and notifies once", async () => {
      for (let i = 0; i < 10; i++) {
        await webhook([{ type: TYPE, publisherId }]);
      }
      const warnings = await warningService.findWarnings({ publisherId });
      expect(warnings).toHaveLength(1);
      expect(warnings[0].occurrences).toBe(10);
      expect(sendTemplate).toHaveBeenCalledTimes(1);
    });

    it("records one history entry per reception, newest first, with what the source sent", async () => {
      await webhook([{ type: TYPE, publisherId, description: "Aucune candidature depuis 3 jours" }]);
      await webhook([{ type: TYPE, publisherId, description: "Aucune candidature depuis 4 jours" }]);
      const [alert] = await warningService.findWarnings({ publisherId });

      const res = await request(app).get(`/warning/${alert.id}/occurrences`).set("Authorization", `jwt ${deploymentUser.token}`);
      expect(res.status).toBe(200);
      expect(res.body.data.map((o: { description: string }) => o.description)).toEqual(["Aucune candidature depuis 4 jours", "Aucune candidature depuis 3 jours"]);
      expect(res.body.data.map((o: { source: string }) => o.source)).toEqual(["metabase", "metabase"]);
      expect(alert.occurrences).toBe(2);
      expect((await request(app).get("/warning/unknown-id/occurrences").set("Authorization", `jwt ${deploymentUser.token}`)).status).toBe(404);
    });

    it("records the legacy job receptions with the job source", async () => {
      const created = await warningService.createWarning({ type: "ERROR_WARNING", publisherId, title: "Flux invalide", source: "job" });
      await warningService.updateWarning(created.id, { description: "FAILED", occurrences: created.occurrences + 1, source: "job" });
      await warningService.updateWarning(created.id, { status: "RESOLVED", resolvedAt: new Date() });
      const untracked = await warningService.createWarning({ type: TYPE, publisherId });

      const list = (id: string) => request(app).get(`/warning/${id}/occurrences`).set("Authorization", `jwt ${deploymentUser.token}`);
      expect((await list(created.id)).body.data).toMatchObject([
        { source: "job", description: "FAILED" },
        { source: "job", title: "Flux invalide" },
      ]);
      expect((await list(untracked.id)).body.data).toEqual([]);
    });

    it("propagates a new or changed procedure URL to the open alert, and keeps it when the replay has none", async () => {
      const procedureUrl = (url?: string) => webhook([{ type: TYPE, publisherId, procedureUrl: url }]);
      const current = async () => (await warningService.findWarnings({ publisherId }))[0].procedureUrl;

      await procedureUrl();
      expect(await current()).toBeNull();

      await procedureUrl("https://notion.so/v1");
      expect(await current()).toBe("https://notion.so/v1");

      await procedureUrl("https://notion.so/v2");
      expect(await current()).toBe("https://notion.so/v2");

      await procedureUrl();
      expect(await current()).toBe("https://notion.so/v2");
      expect(sendTemplate).toHaveBeenCalledTimes(1);
    });

    it("opens a new alert and notifies again when the problem comes back after a resolution", async () => {
      await webhook([{ type: TYPE, publisherId }]);
      const [first] = await warningService.findWarnings({ publisherId });
      await warningService.updateWarning(first.id, { status: "RESOLVED" });

      const res = await webhook([{ type: TYPE, publisherId }]);
      expect(res.body.data.created).toBe(1);
      expect(await warningService.findWarnings({ publisherId })).toHaveLength(2);
      expect(sendTemplate).toHaveBeenCalledTimes(2);
    });

    it("opens one alert per item key for the same advertiser and type, each notified once with its own label", async () => {
      for (let i = 0; i < 2; i++) {
        await webhook([
          { type: TYPE, publisherId, itemId: "c1", itemLabel: "Campagne 1" },
          { type: TYPE, publisherId, itemId: "c2", itemLabel: "Campagne 2" },
        ]);
      }
      const warnings = await warningService.findWarnings({ publisherId });
      expect(warnings.map((w) => [w.itemId, w.itemLabel, w.occurrences]).sort()).toEqual([
        ["c1", "Campagne 1", 2],
        ["c2", "Campagne 2", 2],
      ]);
      expect(sendTemplate).toHaveBeenCalledTimes(2);
    });

    it("keeps keyless alerts apart from keyed ones, and resolving one leaves the others open", async () => {
      await webhook([
        { type: TYPE, publisherId },
        { type: TYPE, publisherId },
        { type: TYPE, publisherId, itemId: "c1" },
      ]);
      const warnings = await warningService.findWarnings({ publisherId });
      expect(warnings).toHaveLength(2);
      const keyless = warnings.find((w) => !w.itemId)!;
      expect(keyless.occurrences).toBe(2);
      await warningService.updateWarning(keyless.id, { status: "RESOLVED" });
      expect((await warningService.findWarnings({ publisherId, status: "TODO" })).map((w) => w.itemId)).toEqual(["c1"]);
    });

    it("groups the alerts of one advertiser (several types) while keeping them separate", async () => {
      await webhook([
        { type: TYPE, publisherId },
        { type: "ERROR_WARNING", publisherId },
      ]);
      const res = await request(app).post("/warning/search").set("Authorization", `jwt ${deploymentUser.token}`).send({ publisherId, open: true });
      expect(res.body.data.map((w: { type: string }) => w.type).sort()).toEqual(["ERROR_WARNING", TYPE]);
      // Pas de notion d'incident : un mail par alerte (pas de regroupement)
      expect(sendTemplate).toHaveBeenCalledTimes(2);
    });
  });
});

describe("Dashboard warning controller", () => {
  let token: string;
  let publisherId: string;

  beforeEach(async () => {
    const publisher = await createTestPublisher({ moderator: true });
    publisherId = publisher.id;
    const { token: userToken } = await createTestUser({ role: "user", publishers: [publisherId] });
    token = userToken;
  });

  const authHeader = () => ({ Authorization: `jwt ${token}` });

  it("allows GET /warning/state for an authenticated user", async () => {
    const res = await request(app).get("/warning/state").set(authHeader());

    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });

  it("allows POST /warning/search for an accessible publisher", async () => {
    const res = await request(app).post("/warning/search").set(authHeader()).send({ publisherId });

    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(403);
  });
});

describe("Admin alerts screen endpoints", () => {
  let adminAuth: { Authorization: string };
  let publisherId: string;

  beforeEach(async () => {
    const { token } = await createTestUser({ role: "admin" });
    adminAuth = { Authorization: `jwt ${token}` };
    publisherId = (await createTestPublisher({ isAnnonceur: true })).id;
  });

  it("paginates POST /warning/search with a total, and keeps the full list without page", async () => {
    for (const type of ["TRACKING_WARNING", "ERROR_WARNING", "EMPTY_WARNING"]) {
      await warningService.createWarning({ type, publisherId });
    }

    const paged = await request(app).post("/warning/search").set(adminAuth).send({ status: "TODO", page: 2, size: 2 });
    expect(paged.status).toBe(200);
    expect(paged.body.total).toBe(3);
    expect(paged.body.data).toHaveLength(1);

    const legacy = await request(app).post("/warning/search").set(adminAuth).send({ open: true });
    expect(legacy.body.data).toHaveLength(3);
    expect(legacy.body.total).toBeUndefined();
  });

  it("filters by status", async () => {
    await warningService.createWarning({ type: "TRACKING_WARNING", publisherId });
    await warningService.createWarning({ type: "ERROR_WARNING", publisherId, status: "RESOLVED" });

    const res = await request(app).post("/warning/search").set(adminAuth).send({ status: "RESOLVED", page: 1 });
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].type).toBe("ERROR_WARNING");

    const several = await request(app)
      .post("/warning/search")
      .set(adminAuth)
      .send({ status: ["TODO", "IN_PROGRESS"], page: 1 });
    expect(several.body.data.map((w: { type: string }) => w.type)).toEqual(["TRACKING_WARNING"]);
  });

  it("filters by assignee, unassigned, and all statuses without filter", async () => {
    const { user } = await createTestUser({ role: "admin" });
    await warningService.createWarning({ type: "TRACKING_WARNING", publisherId, assigneeIds: [user.id] });
    await warningService.createWarning({ type: "ERROR_WARNING", publisherId, status: "RESOLVED" });

    const search = (body: object) =>
      request(app)
        .post("/warning/search")
        .set(adminAuth)
        .send({ page: 1, ...body });
    expect((await search({ assigneeId: user.id })).body.data.map((w: { type: string }) => w.type)).toEqual(["TRACKING_WARNING"]);
    expect((await search({ unassigned: true })).body.data.map((w: { type: string }) => w.type)).toEqual(["ERROR_WARNING"]);
    expect((await search({})).body.total).toBe(2);
  });

  it("gets an alert by id, 404 when unknown", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });
    const ok = await request(app).get(`/warning/${alert.id}`).set(adminAuth);
    expect(ok.status).toBe(200);
    expect(ok.body.data.id).toBe(alert.id);

    expect((await request(app).get("/warning/unknown-id").set(adminAuth)).status).toBe(404);
  });

  it("records the manual resolution and clears it when the alert is reopened", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });

    const resolved = await request(app).put(`/warning/${alert.id}/status`).set(adminAuth).send({ status: "RESOLVED" });
    expect(resolved.status).toBe(200);
    expect(resolved.body.data).toMatchObject({ status: "RESOLVED", resolutionSource: "manual" });

    const reopened = await request(app).put(`/warning/${alert.id}/status`).set(adminAuth).send({ status: "IN_PROGRESS" });
    expect(reopened.body.data).toMatchObject({ status: "IN_PROGRESS", resolvedAt: null, resolutionSource: null });
  });

  it("does not reclassify an already resolved alert with an unknown resolution source", async () => {
    const resolvedAt = new Date("2026-11-01T10:00:00Z");
    const alert = await warningService.createWarning({ type: TYPE, publisherId, status: "RESOLVED", resolvedAt });

    const res = await request(app).put(`/warning/${alert.id}/status`).set(adminAuth).send({ status: "RESOLVED" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "RESOLVED", resolutionSource: null, resolvedAt: resolvedAt.toISOString() });
  });

  it("returns 409 when reopening an alert while another one is open for the same publisher and type", async () => {
    const resolved = await warningService.createWarning({ type: TYPE, publisherId, status: "RESOLVED" });
    await warningService.createWarning({ type: TYPE, publisherId });

    const res = await request(app).put(`/warning/${resolved.id}/status`).set(adminAuth).send({ status: "TODO" });
    expect(res.status).toBe(409);
  });

  it("rejects non-admin users and unknown alerts", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });
    const { token } = await createTestUser({ role: "user", publishers: [publisherId] });
    const userAuth = { Authorization: `jwt ${token}` };

    expect((await request(app).put(`/warning/${alert.id}/status`).set(userAuth).send({ status: "RESOLVED" })).status).toBe(401);
    expect((await request(app).get(`/warning/${alert.id}`).set(userAuth)).status).toBe(401);
    expect((await request(app).put("/warning/unknown-id/status").set(adminAuth).send({ status: "RESOLVED" })).status).toBe(404);
  });
});

describe("Alert comments", () => {
  let adminAuth: { Authorization: string };
  let admin: Awaited<ReturnType<typeof createTestUser>>;
  let publisherId: string;

  beforeEach(async () => {
    admin = await createTestUser({ role: "admin" });
    adminAuth = { Authorization: `jwt ${admin.token}` };
    publisherId = (await createTestPublisher({ isAnnonceur: true })).id;
  });

  it("exposes resolvedAt once the alert is resolved", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });
    const resolved = await request(app).put(`/warning/${alert.id}/status`).set(adminAuth).send({ status: "RESOLVED" });
    expect(resolved.body.data.resolvedAt).toBeTruthy();
  });

  it("lists, adds and edits comments (author only)", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });
    const created = await request(app).post(`/warning/${alert.id}/comments`).set(adminAuth).send({ body: "  Partenaire relancé  " });
    expect(created.body.data).toMatchObject({ body: "Partenaire relancé", author: { id: admin.user.id } });

    const edited = await request(app).put(`/warning/${alert.id}/comments/${created.body.data.id}`).set(adminAuth).send({ body: "Corrigé" });
    expect(edited.body.data.body).toBe("Corrigé");

    const other = await createTestUser({ role: "admin" });
    const forbidden = await request(app)
      .put(`/warning/${alert.id}/comments/${created.body.data.id}`)
      .set({ Authorization: `jwt ${other.token}` })
      .send({ body: "x" });
    expect(forbidden.status).toBe(403);

    expect((await request(app).post(`/warning/${alert.id}/comments`).set(adminAuth).send({ body: "  " })).status).toBe(400);
    const list = await request(app).get(`/warning/${alert.id}/comments`).set(adminAuth);
    expect(list.body.data.map((c: { body: string }) => c.body)).toEqual(["Corrigé"]);
  });

  it("hides the identity of a deleted author", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId });
    await request(app).post(`/warning/${alert.id}/comments`).set(adminAuth).send({ body: "Fait" });
    await userService.updateUser(admin.user.id, { deletedAt: new Date() });

    const { token } = await createTestUser({ role: "admin" });
    const list = await request(app)
      .get(`/warning/${alert.id}/comments`)
      .set({ Authorization: `jwt ${token}` });
    expect(list.body.data).toMatchObject([{ body: "Fait", author: null }]);
  });
});

describe("Alert email reply", () => {
  let assignee: Awaited<ReturnType<typeof createTestUser>>;
  let publisherId: string;

  beforeEach(async () => {
    sendTemplate.mockClear();
    assignee = await createTestUser({ role: "user" });
    publisherId = (await createTestPublisher({ isAnnonceur: true, deploymentUserId: assignee.user.id })).id;
  });

  const reply = (items: object[], token = "test-alerts-token") => request(app).post("/inbound-email").set("Authorization", `Bearer ${token}`).send({ items });
  // `user` : destinataire du mail d'alerte (son adresse de réponse) ; `from` peut être n'importe quel alias.
  const mail = (warningId: string, user: { id: string }, body: string, messageId = "<m1@mail>", from = "alias.dsi@example.com") => ({
    MessageId: messageId,
    From: { Address: from },
    Recipients: [alertReplyAddress(warningId, user.id)],
    ExtractedMarkdownMessage: body,
  });

  it("sets a reply-to address on the alert email", async () => {
    await request(app)
      .post("/warning/webhook/metabase")
      .set("Authorization", "Bearer test-alerts-token")
      .send({
        type: "alert",
        data: { type: "question", question_name: "q", raw_data: { cols: ["publisher_id", "type"], rows: [[publisherId, TYPE]] } },
      });
    const alert = await warningService.findOneWarning({ publisherId, type: TYPE });
    expect(sendTemplate.mock.calls[0][1].replyTo).toBe(alertReplyAddress(alert!.id, assignee.user.id));
  });
  it("resolves the alert and stores the reply as a comment, once per message", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, assigneeIds: [assignee.user.id] });
    // Réponse envoyée depuis un alias, différent de l'email du compte.
    const item = mail(alert.id, assignee.user, "Tracking rétabli côté partenaire");

    expect((await reply([item])).body.data.processed).toBe(1);
    expect((await reply([item])).body.data.processed).toBe(0);

    const after = await warningService.findWarningById(alert.id);
    expect(after).toMatchObject({ status: "RESOLVED", resolutionSource: "manual" });
    const comments = await warningCommentService.findComments(alert.id);
    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ body: "Tracking rétabli côté partenaire", author: { id: assignee.user.id } });
  });

  it("ignores automatic replies and unknown address prefixes", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, assigneeIds: [assignee.user.id] });

    const autoReplies = [{ "Auto-Submitted": "auto-replied" }, { "X-Autoreply": "yes" }, { Precedence: "auto_reply" }];
    const items: object[] = autoReplies.map((Headers, i) => ({ ...mail(alert.id, assignee.user, "Je suis absent", `<auto-${i}>`), Headers }));
    items.push({ ...mail(alert.id, assignee.user, "x", "<other>"), Recipients: [`autre-${alert.id}@api-engagement.example.com`] });

    expect((await reply(items)).body.data.processed).toBe(0);
    expect((await warningService.findWarningById(alert.id))?.status).toBe("TODO");

    const human = { ...mail(alert.id, assignee.user, "Réglé", "<human>"), Headers: { "Auto-Submitted": "no" } };
    expect((await reply([human])).body.data.processed).toBe(1);
  });
  it("adds the comment even when the alert is already resolved", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, assigneeIds: [assignee.user.id], status: "RESOLVED" });
    expect((await reply([mail(alert.id, assignee.user, "Précision")])).body.data.processed).toBe(1);
    expect((await warningCommentService.findComments(alert.id)).map((c) => c.body)).toEqual(["Précision"]);
  });
  it("rejects an address with a missing or forged signature", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, assigneeIds: [assignee.user.id] });
    const item = (address: string, messageId: string) => ({ ...mail(alert.id, assignee.user, "Réglé", messageId), Recipients: [address] });
    const domain = "api-engagement.example.com";

    const forged = [`alerte-${alert.id}@${domain}`, `alerte-${alert.id}.0123456789abcdef@${domain}`];
    expect((await reply(forged.map((a, i) => item(a, `<forged-${i}>`)))).body.data.processed).toBe(0);
    expect((await warningService.findWarningById(alert.id))?.status).toBe("TODO");
    expect(alertReplyAddress(alert.id, assignee.user.id).split("@")[0].length).toBeLessThanOrEqual(64);
  });
  it("rejects the address of a non-assignee, ignores unknown alerts and rejects a bad token", async () => {
    const alert = await warningService.createWarning({ type: TYPE, publisherId, assigneeIds: [assignee.user.id] });
    const stranger = await createTestUser({ role: "user" });

    const items = [mail(alert.id, stranger.user, "x"), mail("00000000-0000-0000-0000-000000000000", assignee.user, "x", "<m2>")];
    expect((await reply(items)).body.data.processed).toBe(0);
    expect((await warningService.findWarningById(alert.id))?.status).toBe("TODO");
    expect(captureMessage).toHaveBeenCalledWith("Alert reply rejected: invalid reply address", { extra: { warningId: alert.id } });
    expect((await reply([], "bad")).status).toBe(401);
  });
});

describe("Ignored alerts", () => {
  let publisherId: string;
  let admin: Awaited<ReturnType<typeof createTestUser>>;
  const putStatus = (id: string, body: object) => request(app).put(`/warning/${id}/status`).set("Authorization", `jwt ${admin.token}`).send(body);
  const DAY = 24 * 60 * 60 * 1000;

  beforeEach(async () => {
    sendTemplate.mockClear();
    admin = await createTestUser({ role: "admin" });
    publisherId = (await createTestPublisher({ isAnnonceur: true, deploymentUserId: admin.user.id })).id;
  });

  const ignoreAlert = async (comment?: string) => {
    await webhook([{ type: TYPE, publisherId }]);
    const [alert] = await warningService.findWarnings({ publisherId });
    const res = await putStatus(alert.id, { status: "IGNORED", ...(comment ? { comment } : {}) });
    return { alert, res };
  };

  it("ignores an alert with a trace and the comment in a single comment", async () => {
    const { alert, res } = await ignoreAlert("Newsletter terminée");

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "IGNORED", resolvedAt: null });
    expect(res.body.data.ignoredAt).toBeTruthy();
    expect(new Date(res.body.data.ignoreUntil).getTime() - new Date(res.body.data.ignoredAt).getTime()).toBe(90 * DAY);
    const comments = await warningCommentService.findComments(alert.id);
    expect(comments).toHaveLength(1);
    expect(comments[0]).toMatchObject({ body: 'L\'alerte a été passée en statut "ignorée"\nNewsletter terminée', author: { id: admin.user.id } });
  });

  it("adds the trace line even without a comment, for ignored and resolved, and none for other statuses", async () => {
    const { alert } = await ignoreAlert();
    await putStatus(alert.id, { status: "IN_PROGRESS" });
    await putStatus(alert.id, { status: "RESOLVED", comment: "  " });

    const bodies = (await warningCommentService.findComments(alert.id)).map((c) => c.body);
    expect(bodies).toEqual(['L\'alerte a été passée en statut "ignorée"', 'L\'alerte a été passée en statut "résolue"']);
  });

  it("keeps recording receptions without a new alert nor notification during the delay", async () => {
    const { alert } = await ignoreAlert();
    sendTemplate.mockClear();

    const res = await webhook([{ type: TYPE, publisherId }]);
    expect(res.body.data).toMatchObject({ created: 0, updated: 1, notified: 0 });
    expect(sendTemplate).not.toHaveBeenCalled();
    const warnings = await warningService.findWarnings({ publisherId });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ id: alert.id, status: "IGNORED", occurrences: 2 });
  });

  it("does not block alerts of another type for the same advertiser", async () => {
    await ignoreAlert();

    const res = await webhook([{ type: "ERROR_WARNING", publisherId }]);
    expect(res.body.data).toMatchObject({ created: 1, notified: 1 });
  });

  it("reopens the same alert and notifies again once the delay is over", async () => {
    const { alert } = await ignoreAlert();
    await prisma.warning.update({ where: { id: alert.id }, data: { ignoredAt: new Date(Date.now() - 91 * DAY) } });
    sendTemplate.mockClear();

    const res = await webhook([{ type: TYPE, publisherId }]);
    expect(res.body.data).toMatchObject({ created: 0, updated: 1, notified: 1 });
    const warnings = await warningService.findWarnings({ publisherId });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ id: alert.id, status: "TODO", ignoredAt: null, occurrences: 2 });
  });

  it("restarts the delay when an ignored alert is reopened then ignored again, and clears it on reopening", async () => {
    const { alert } = await ignoreAlert();
    const reopened = await putStatus(alert.id, { status: "IN_PROGRESS" });
    expect(reopened.body.data).toMatchObject({ status: "IN_PROGRESS", ignoredAt: null });

    const again = await putStatus(alert.id, { status: "IGNORED" });
    expect(again.body.data.ignoredAt).toBeTruthy();
  });

  it("allows resolving an ignored alert", async () => {
    const { alert } = await ignoreAlert();
    const res = await putStatus(alert.id, { status: "RESOLVED" });
    expect(res.body.data).toMatchObject({ status: "RESOLVED", ignoredAt: null });
    expect(res.body.data.resolvedAt).toBeTruthy();
  });
});
