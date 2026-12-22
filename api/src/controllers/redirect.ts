import cors from "cors";
import { Request, Response, Router } from "express";
import zod from "zod";

import { JVA_URL, PUBLISHER_IDS } from "@/config";
import { captureException, FORBIDDEN, INVALID_PARAMS, INVALID_QUERY, NOT_FOUND, SERVER_ERROR } from "@/error";
import { ipRateLimiter } from "@/middlewares/rate-limit";
import { campaignService } from "@/services/campaign";
import { generateDemarcheNumeriqueDossierUrl } from "@/services/demarches-simplifiees/utils";
import { missionService } from "@/services/mission";
import { addMissionEmailTracking, getMissionEmailUtms, MISSION_EMAIL_CAMPAIGNS, MISSION_EMAIL_LINKS } from "@/services/mission-email/tracking";
import { publisherService } from "@/services/publisher";
import { statBotService } from "@/services/stat-bot";
import { statEventService } from "@/services/stat-event";
import { userScoringService } from "@/services/user-scoring";
import { widgetService } from "@/services/widget";
import { MissionRecord, StatEventRecord } from "@/types";
import { cleanIdParam, identify, slugify } from "@/utils";
import { buildTrackingUrl, createClickRedirect, isValidTrackingToken, updateBotFlagAfterRedirect } from "@/utils/redirect";
import { SIGNUP_SOURCES } from "@engagement/dto";

const router = Router();
router.use(ipRateLimiter);

const FIVE_MINUTES_IN_MS = 5 * 60 * 1000;

function fiveMinutesAgo() {
  return new Date(Date.now() - FIVE_MINUTES_IN_MS);
}

router.get("/apply", cors({ origin: "*" }), async (req: Request, res: Response) => {
  try {
    const identity = identify(req);
    if (!identity) {
      return res.status(204).send();
    }

    const query = zod
      .object({
        url: zod.string().optional(),
        view: zod.string().optional(),
        publisher: zod.string().optional(),
        mission: zod.string().optional(),
        customAttributes: zod.string().optional(),
        clientEventId: zod.string().optional(),
      })
      .strict()
      .safeParse(req.query);

    if (!query.success) {
      return res.status(204).send();
    }

    let click = null as StatEventRecord | null;
    let mission = null as MissionRecord | null;
    let customAttributes: Record<string, unknown> | undefined;

    if (query.data.customAttributes) {
      try {
        const parsed = JSON.parse(query.data.customAttributes);
        if (parsed && typeof parsed === "object") {
          customAttributes = parsed as Record<string, unknown>;
        }
      } catch (error) {
        return res.status(204).send();
      }
    }
    if (query.data.view) {
      const clickEvent = (await statEventService.findOneStatEventById(query.data.view)) ?? (await statEventService.findOneStatEventByLegacyId(query.data.view));
      if (clickEvent) {
        const hasRecentApply = await statEventService.hasStatEventWithRecentClickId({
          type: "apply",
          clickId: query.data.view,
          since: fiveMinutesAgo(),
        });
        if (hasRecentApply) {
          return;
        }
        if (query.data.clientEventId) {
          const hasRecentClientEvent = await statEventService.hasStatEventWithRecentClientEventId({
            type: "apply",
            clientEventId: query.data.clientEventId,
            toPublisherId: clickEvent.toPublisherId,
            since: fiveMinutesAgo(),
          });
          if (hasRecentClientEvent) {
            return;
          }
        }
        click = clickEvent;
      } else {
        captureException(new Error(`[Apply] Click not found`), {
          extra: {
            clickId: query.data.view,
            clientEventId: query.data.clientEventId,
            publisher: query.data.publisher,
            mission: query.data.mission,
          },
        });
      }
    }
    if (!click) {
      return;
    }

    if (query.data.mission) {
      // La mission peut être introuvable sans que ce soit une anomalie : le candidat peut postuler
      // à une mission qui existe chez l'annonceur (ex. Service Civique) mais qui n'a pas encore été
      // importée en base, ou à une mission différente de celle qu'il a cliquée. Dans ces cas, on
      // retombe plus bas sur la mission du click (cf. `if (click && !mission)`) pour ne pas perdre
      // l'apply. On ne remonte donc pas d'erreur ici.
      mission = await missionService.findMissionByClientAndPublisher(query.data.mission, click.toPublisherId || query.data.publisher || "");
    }

    const statBot = await statBotService.findStatBotByUser(identity.user);

    const obj = {
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      type: "apply",
      createdAt: new Date(),
      isBot: statBot ? true : false,
    } as StatEventRecord;

    if (customAttributes) {
      obj.customAttributes = customAttributes;
    }
    if (query.data.clientEventId) {
      obj.clientEventId = query.data.clientEventId;
    }

    if (mission) {
      obj.missionId = mission.id;
      obj.toPublisherId = mission.publisherId;
      obj.toPublisherName = mission.publisherName || "";
    }
    if (click) {
      obj.clickUser = click.user;
      obj.clickId = click._id;
      obj.source = click.source || "publisher";
      obj.sourceName = click.sourceName || "";
      obj.sourceId = click.sourceId || "";
      obj.fromPublisherId = click.fromPublisherId || "";
      obj.fromPublisherName = click.fromPublisherName || "";
    }

    if (click && !mission) {
      // Fallback quand la mission n'a pas pu être résolue (mission pas encore importée, ou mission
      // différente de celle cliquée) : on rattache l'événement à la mission du click pour ne pas le
      // perdre. L'attribution mission peut alors différer de la mission réellement visée, mais
      // l'annonceur (toPublisher) reste correct.
      obj.missionId = click.missionId;
      obj.toPublisherId = click.toPublisherId;
      obj.toPublisherName = click.toPublisherName;
    }

    const id = await statEventService.createStatEvent(obj);
    return res.status(200).send({ ok: true, id });
  } catch (error) {
    captureException(error);
  }
});

router.get("/account", cors({ origin: "*" }), async (req: Request, res: Response) => {
  try {
    const identity = identify(req);
    if (!identity) {
      return res.status(204).send();
    }

    const query = zod
      .object({
        url: zod.string().optional(),
        view: zod.string().optional(),
        publisher: zod.string().optional(),
        mission: zod.string().optional(),
        clientEventId: zod.string().optional(),
      })
      .strict()
      .safeParse(req.query);

    if (!query.success) {
      return res.status(204).send();
    }

    let click = null as StatEventRecord | null;
    let mission = null as MissionRecord | null;

    if (query.data.view) {
      const clickEvent = (await statEventService.findOneStatEventById(query.data.view)) ?? (await statEventService.findOneStatEventByLegacyId(query.data.view));
      if (clickEvent) {
        const hasRecentAccount = await statEventService.hasStatEventWithRecentClickId({
          type: "account",
          clickId: query.data.view,
          since: fiveMinutesAgo(),
        });
        if (hasRecentAccount) {
          return;
        }
        if (query.data.clientEventId) {
          const hasRecentClientEvent = await statEventService.hasStatEventWithRecentClientEventId({
            type: "account",
            clientEventId: query.data.clientEventId,
            toPublisherId: clickEvent.toPublisherId,
            since: fiveMinutesAgo(),
          });
          if (hasRecentClientEvent) {
            return;
          }
        }
        click = clickEvent;
      } else {
        captureException(new Error(`[Account] Click not found`), {
          extra: {
            clickId: query.data.view,
            clientEventId: query.data.clientEventId,
            publisher: query.data.publisher,
            mission: query.data.mission,
          },
        });
      }
    }
    if (!click) {
      return;
    }

    if (query.data.mission) {
      // Voir la route /apply : la mission peut légitimement être introuvable (pas encore importée,
      // ou différente de celle cliquée). On retombe plus bas sur la mission du click, sans remonter
      // d'erreur.
      mission = await missionService.findMissionByClientAndPublisher(query.data.mission, click.toPublisherId || query.data.publisher || "");
    }

    const statBot = await statBotService.findStatBotByUser(identity.user);

    const obj = {
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      type: "account",
      createdAt: new Date(),
      isBot: statBot ? true : false,
    } as StatEventRecord;

    if (query.data.clientEventId) {
      obj.clientEventId = query.data.clientEventId;
    }
    if (mission) {
      obj.missionId = mission.id;
      obj.toPublisherId = mission.publisherId;
      obj.toPublisherName = mission.publisherName || "";
    }
    if (click) {
      obj.clickUser = click.user;
      obj.clickId = click._id;
      obj.source = click.source || "publisher";
      obj.sourceName = click.sourceName || "";
      obj.sourceId = click.sourceId || "";
      obj.fromPublisherId = click.fromPublisherId || "";
      obj.fromPublisherName = click.fromPublisherName || "";
    }

    if (click && !mission) {
      // Fallback quand la mission n'a pas pu être résolue (mission pas encore importée, ou mission
      // différente de celle cliquée) : on rattache l'événement à la mission du click pour ne pas le
      // perdre. L'attribution mission peut alors différer de la mission réellement visée, mais
      // l'annonceur (toPublisher) reste correct.
      obj.missionId = click.missionId;
      obj.toPublisherId = click.toPublisherId;
      obj.toPublisherName = click.toPublisherName;
    }

    const id = await statEventService.createStatEvent(obj);
    return res.status(200).send({ ok: true, id });
  } catch (error: any) {
    captureException(error);
  }
});

router.get("/campaign/:id", cors({ origin: "*" }), async (req, res) => {
  let href: string | null = null;
  let redirected = false;
  try {
    const params = zod
      .object({
        id: zod.string().transform(cleanIdParam),
      })
      .required()
      .safeParse(req.params);

    if (!params.success) {
      return res.redirect(302, JVA_URL);
    }

    if (params.data.id.length > 24 && !params.data.id.includes("-")) {
      params.data.id = params.data.id.slice(0, 24); // Fix some badly copy pasted mongo ids
    }

    const campaign = await campaignService.findCampaignById(params.data.id);
    if (!campaign || !campaign.url) {
      return res.redirect(302, JVA_URL);
    }
    href = campaign.url;

    const identity = identify(req);
    if (!identity) {
      return res.redirect(302, campaign.url);
    }

    const fromPublisher = await publisherService.findOnePublisherById(campaign.fromPublisherId);
    const toPublisher = await publisherService.findOnePublisherById(campaign.toPublisherId);

    const obj = {
      type: "click",
      user: identity.user,
      referer: identity.referer,
      userAgent: identity.userAgent,
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      source: "campaign",
      sourceName: campaign.name || "",
      sourceId: campaign.id || "",
      createdAt: new Date(),
      toPublisherId: campaign.toPublisherId,
      toPublisherName: toPublisher?.name || "",
      fromPublisherId: campaign.fromPublisherId,
      fromPublisherName: fromPublisher?.name || "",
      isBot: false,
    } as StatEventRecord;

    const clickId = await statEventService.createStatEvent(obj);
    // Une campagne n'a pas de mission : l'URL est saisie librement par le diffuseur. Si elle pointe
    // directement sur une démarche numérique de l'annonceur, on préremplit l'annotation avec l'id du clic
    // pour que le job d'import des candidatures puisse rattacher le dossier à cette redirection.
    const demarcheUrl = await generateDemarcheNumeriqueDossierUrl(campaign.url, campaign.toPublisherId, clickId);
    href = buildTrackingUrl(demarcheUrl || href, clickId).href;
    console.log(`[redirect] campaign ${campaign.id} -> ${href}`);
    res.redirect(302, href);
    redirected = true;

    // Update stats just created to add isBot (do it after redirect to avoid delay)
    const statBot = await statBotService.findStatBotByUser(identity.user);
    if (statBot) {
      await statEventService.updateStatEvent(clickId, { isBot: true });
    }
  } catch (error) {
    captureException(error);
    if (redirected) {
      return;
    }
    if (href) {
      return res.redirect(302, href);
    } else {
      return res.redirect(302, JVA_URL);
    }
  }
});

router.get("/widget/:id", cors({ origin: "*" }), async (req: Request, res: Response) => {
  let href: string | null = null;
  let redirected = false;
  try {
    const params = zod
      .object({
        id: zod.string().transform(cleanIdParam),
      })
      .required()
      .safeParse(req.params);

    const query = zod
      .object({
        widgetId: zod.string().min(1).optional(),
        requestId: zod.string().optional(),
      })
      .safeParse(req.query);

    if (!params.success) {
      return res.redirect(302, JVA_URL);
    }

    const identity = identify(req);

    const mission = await missionService.findOneMission(params.data.id);
    if (!mission) {
      return res.redirect(302, JVA_URL);
    }
    href = mission.applicationUrl || JVA_URL;
    if (!identity) {
      return res.redirect(302, href);
    }

    if (!query.success || !query.data.widgetId) {
      return res.redirect(302, href);
    }

    const widget = await widgetService.findOneWidgetById(query.data.widgetId);
    if (!widget) {
      return res.redirect(302, href);
    }

    const obj = {
      type: "click",
      user: identity.user,
      referer: identity.referer,
      userAgent: identity.userAgent,
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      requestId: query.data.requestId,
      source: "widget",
      sourceName: widget.name || "",
      sourceId: widget.id || "",
      createdAt: new Date(),
      missionId: mission.id,
      toPublisherId: mission.publisherId,
      toPublisherName: mission.publisherName || "",
      fromPublisherId: widget.fromPublisherId,
      fromPublisherName: widget.fromPublisherName,
      isBot: false,
    } as StatEventRecord;

    const { clickId, url } = await createClickRedirect(obj, mission, href, {
      source: "api_engagement",
      medium: "widget",
      campaign: slugify(widget.name),
    });

    res.redirect(302, url.href);
    redirected = true;
    await updateBotFlagAfterRedirect(identity.user, clickId);
  } catch (error: any) {
    captureException(error);
    if (redirected) {
      return;
    }
    if (href) {
      res.redirect(302, href);
    } else {
      res.status(500).send({ ok: false, code: SERVER_ERROR, message: error.message });
    }
  }
});

router.get("/seo/:id", cors({ origin: "*" }), async (req: Request, res: Response) => {
  try {
    const params = zod
      .object({
        id: zod.string().transform(cleanIdParam),
      })
      .required()
      .safeParse(req.params);

    if (!params.success) {
      captureException(params.error, { extra: { params: req.params } });
      return res.redirect(302, JVA_URL);
    }

    const identity = identify(req);
    const mission = await missionService.findOneMission(params.data.id);
    if (!mission) {
      return res.redirect(302, JVA_URL);
    }
    if (!identity) {
      return res.redirect(302, mission.applicationUrl || JVA_URL);
    }

    const obj = {
      type: "click",
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      createdAt: new Date(),
      source: "seo",

      missionId: mission.id,

      toPublisherId: mission.publisherId,
      toPublisherName: mission.publisherName,

      fromPublisherId: PUBLISHER_IDS.API_ENGAGEMENT,
      fromPublisherName: "API Engagement",
      isBot: false,
    } as StatEventRecord;

    const clickId = await statEventService.createStatEvent(obj);
    const demarcheUrl = await generateDemarcheNumeriqueDossierUrl(mission.applicationUrl, mission.publisherId, clickId);
    const url = new URL(demarcheUrl || mission.applicationUrl || JVA_URL);

    url.searchParams.set("apiengagement_id", clickId);
    url.searchParams.set("utm_source", "api_engagement");
    url.searchParams.set("utm_medium", "google");
    url.searchParams.set("utm_campaign", "seo");
    res.redirect(302, url.href);

    // Update stats just created to add isBot (do it after redirect to avoid delay)
    const statBot = await statBotService.findStatBotByUser(identity.user);
    if (statBot) {
      await statEventService.updateStatEvent(clickId, { isBot: true });
    }
  } catch (error: any) {
    captureException(error);
    res.status(500).send({ ok: false, code: SERVER_ERROR, message: error.message });
  }
});

router.get("/email/:missionId/:publisherId", cors({ origin: "*" }), async (req, res) => {
  let href: string | null = null;
  let redirected = false;

  try {
    const params = zod
      .object({
        missionId: zod.string(),
        publisherId: zod.string(),
      })
      .safeParse(req.params);

    const query = zod
      .object({
        user_scoring_id: zod.uuid().optional(),
        email_source: zod.enum(SIGNUP_SOURCES).optional(),
      })
      .safeParse(req.query);

    if (!params.success || !query.success) {
      return res.redirect(302, JVA_URL);
    }

    const userScoringId = query.data.user_scoring_id;
    const emailSource = query.data.email_source;
    const campaign = zod.enum(MISSION_EMAIL_CAMPAIGNS).safeParse(req.query.utm_campaign);
    const emailUtms = campaign.success ? getMissionEmailUtms(campaign.data) : undefined;
    // Zone de clic dans l'email (carte ou bouton) : enregistrée avec le clic, pas transmise à l'annonceur.
    const emailLink = zod.enum(MISSION_EMAIL_LINKS).optional().catch(undefined).parse(req.query.email_link);

    const mission = await missionService.findOneMission(params.data.missionId);
    if (!mission) {
      return res.redirect(302, JVA_URL);
    }
    href = mission.applicationUrl || JVA_URL;

    const identity = identify(req);
    if (!identity) {
      return res.redirect(302, href);
    }

    if (userScoringId) {
      const userScoringExists = await userScoringService.exists(userScoringId);
      if (!userScoringExists) {
        return res.redirect(302, href);
      }
    }

    const fromPublisher = await publisherService.findOnePublisherById(params.data.publisherId);
    if (!fromPublisher) {
      return res.redirect(302, href);
    }

    const obj = {
      type: "click",
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      source: "email",
      sourceId: "",
      sourceName: "email",
      customAttributes: {
        ...(userScoringId ? { user_scoring_id: userScoringId } : {}),
        ...(emailSource ? { email_source: emailSource } : {}),
        ...emailUtms,
        ...(emailLink ? { email_link: emailLink } : {}),
      },
      createdAt: new Date(),
      missionId: mission.id,
      toPublisherId: mission.publisherId,
      toPublisherName: mission.publisherName || "",
      fromPublisherId: fromPublisher.id,
      fromPublisherName: fromPublisher.name || "",
      isBot: false,
    } as unknown as StatEventRecord;

    const { clickId, url } = await createClickRedirect(obj, mission, href, {
      source: slugify(fromPublisher.name || fromPublisher.id || "email"),
      medium: "email",
      campaign: userScoringId ? "user_scoring" : "mission_email",
    });

    // Conserve les MTM historiques de Service Civique et applique les UTM de l'email.
    res.redirect(302, campaign.success ? addMissionEmailTracking(url, campaign.data) : url.href);
    redirected = true;

    await updateBotFlagAfterRedirect(identity.user, clickId);
  } catch (error: any) {
    captureException(error);
    if (redirected) {
      return;
    }
    if (href) {
      return res.redirect(302, href);
    }
    return res.redirect(302, JVA_URL);
  }
});

router.get("/notrack/:id", cors({ origin: "*" }), async (req, res, next) => {
  try {
    const params = zod
      .object({
        id: zod.string().transform(cleanIdParam),
      })
      .required()
      .safeParse(req.params);

    if (!params.success) {
      return res.redirect(302, JVA_URL);
    }

    const mission = await missionService.findOneMission(params.data.id);
    if (!mission) {
      return res.redirect(302, JVA_URL);
    }

    const url = new URL(mission.applicationUrl || JVA_URL);
    res.redirect(302, url.href);
  } catch (error: any) {
    captureException(error);
    res.status(500).send({ ok: false, code: SERVER_ERROR, message: error.message });
  }
});

router.get("/:statsId/confirm-human", cors({ origin: "*" }), async (req, res) => {
  try {
    const params = zod.object({ statsId: zod.string() }).safeParse(req.params);
    const query = zod.object({ token: zod.string().min(1).optional() }).safeParse(req.query);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    if (!query.success) {
      return res.status(400).send({ ok: false, code: INVALID_QUERY, message: query.error });
    }

    if (!query.data.token) {
      captureException(new Error("[Tracking] Confirmation received without tracking token"), {
        extra: {
          statsId: params.data.statsId,
          host: req.get("host") || "",
          origin: req.get("origin") || "",
        },
      });
    } else if (!isValidTrackingToken(query.data.token, params.data.statsId)) {
      return res.status(403).send({ ok: false, code: FORBIDDEN });
    }

    await statEventService.updateStatEvent(params.data.statsId, { isHuman: true });

    return res.status(200).send({ ok: true });
  } catch (error: any) {
    if (error.statusCode === 404 || error.code === "P2025") {
      return res.status(404).send({ ok: false, code: NOT_FOUND });
    }
    // If another concurrent update already set the flag, treat as success
    if (error.statusCode === 409 || error?.meta?.statusCode === 409) {
      return res.status(200).send({ ok: true, alreadyUpdated: true });
    }
    captureException(error);
    return res.status(500).send({ ok: false, code: SERVER_ERROR });
  }
});

router.get("/:missionId/:publisherId", cors({ origin: "*" }), async (req, res) => {
  let href: string | null = null;
  try {
    const params = zod
      .object({
        missionId: zod.string(),
        publisherId: zod.string().transform(cleanIdParam),
      })
      .safeParse(req.params);

    const query = zod
      .object({
        tags: zod.string().optional(),
        user_scoring_id: zod.uuid().optional(),
      })
      .safeParse(req.query);

    if (!params.success) {
      return res.redirect(302, "https://www.service-civique.gouv.fr/");
    }

    const identity = identify(req);

    const mission = await missionService.findOneMission(params.data.missionId);
    if (!mission) {
      return res.redirect(302, "https://www.service-civique.gouv.fr/");
    }
    if (!identity) {
      return res.redirect(302, mission.applicationUrl || JVA_URL);
    }
    href = mission.applicationUrl || JVA_URL;

    const fromPublisher = await publisherService.findOnePublisherById(params.data.publisherId);
    if (!fromPublisher) {
      return res.redirect(302, "https://www.service-civique.gouv.fr/");
    }

    const queryData = query.success ? query.data : undefined;
    const userScoringId = queryData?.user_scoring_id && (await userScoringService.exists(queryData.user_scoring_id)) ? queryData.user_scoring_id : undefined;
    // Cette attribution de campagne est indépendante du quiz et ne remplace pas le diffuseur.
    const originParam = zod.uuid().safeParse(req.query.origin_click_id);
    const originClick =
      originParam.success && fromPublisher.id === PUBLISHER_IDS.PLATEFORME_ENGAGEMENT ? await statEventService.findOneStatEventById(originParam.data.toLowerCase()) : null;
    const originClickId = originClick?.type === "click" && originClick.source === "campaign" && originClick.sourceId ? originClick._id : undefined;

    const obj = {
      type: "click",
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      source: "publisher",
      sourceId: fromPublisher?.id || "",
      sourceName: fromPublisher?.name || "",
      createdAt: new Date(),
      missionId: mission.id,
      toPublisherId: mission.publisherId,
      toPublisherName: mission.publisherName || "",

      fromPublisherId: fromPublisher?.id || "",
      fromPublisherName: fromPublisher?.name || "",
      isBot: false,
      tags: queryData?.tags ? (queryData.tags.includes(",") ? queryData.tags.split(",").map((tag) => tag.trim()) : [queryData.tags]) : undefined,
      customAttributes:
        userScoringId || originClickId ? { ...(userScoringId ? { user_scoring_id: userScoringId } : {}), ...(originClickId ? { origin_click_id: originClickId } : {}) } : undefined,
    } as StatEventRecord;

    const { clickId, url } = await createClickRedirect(obj, mission, href, {
      source: "api_engagement",
      medium: "api",
      campaign: slugify(fromPublisher?.name || "unknown"),
    });

    res.redirect(302, url.href);

    await updateBotFlagAfterRedirect(identity.user, clickId);
  } catch (error: any) {
    captureException(error);
    if (href) {
      res.redirect(302, href);
    } else {
      res.status(500).send({ ok: false, code: SERVER_ERROR, message: error.message });
    }
  }
});

router.get("/impression/campaign/:campaignId", cors({ origin: "*" }), async (req, res) => {
  try {
    const identity = identify(req);
    if (!identity) {
      return res.status(204).send();
    }

    const params = zod
      .object({
        campaignId: zod.string().transform(cleanIdParam),
      })
      .safeParse(req.params);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }

    const campaign = await campaignService.findCampaignById(params.data.campaignId);
    if (!campaign) {
      return res.status(404).send({ ok: false, code: NOT_FOUND });
    }

    const fromPublisher = await publisherService.findOnePublisherById(campaign.fromPublisherId);
    if (!fromPublisher) {
      return res.status(404).send({ ok: false, code: NOT_FOUND });
    }

    const statBot = await statBotService.findStatBotByUser(identity.user);

    const obj = {
      type: "print",
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      createdAt: new Date(),
      tag: "link",

      toPublisherId: campaign.toPublisherId,
      toPublisherName: (await publisherService.findOnePublisherById(campaign.toPublisherId))?.name || "",

      fromPublisherId: fromPublisher.id,
      fromPublisherName: fromPublisher.name,

      source: "campaign",
      sourceId: campaign.id,
      sourceName: campaign.name,
      isBot: statBot ? true : false,
    } as StatEventRecord;

    const printId = await statEventService.createStatEvent(obj);
    res.status(200).send({ ok: true, data: { ...obj, _id: printId } });
  } catch (error) {
    captureException(error);
  }
});

router.get("/impression/:missionId/:publisherId", cors({ origin: "*" }), async (req, res) => {
  try {
    const identity = identify(req);
    if (!identity) {
      return res.status(204).send();
    }

    const params = zod
      .object({
        missionId: zod.string(),
        publisherId: zod.string().transform(cleanIdParam),
      })
      .safeParse(req.params);

    const query = zod
      .object({
        tracker: zod.string().optional(),
        sourceId: zod.string().optional(),
        requestId: zod.string().optional(),
      })
      .safeParse(req.query);

    if (!params.success) {
      return res.status(400).send({ ok: false, code: INVALID_PARAMS, message: params.error });
    }
    if (!query.success) {
      return res.status(400).send({ ok: false, code: INVALID_QUERY, message: query.error });
    }

    const mission = await missionService.findOneMission(params.data.missionId);
    if (!mission) {
      return res.status(404).send({ ok: false, code: NOT_FOUND });
    }

    const fromPublisher = await publisherService.findOnePublisherById(params.data.publisherId);
    if (!fromPublisher) {
      return res.status(404).send({ ok: false, code: NOT_FOUND });
    }

    const source = query.data.sourceId ? await widgetService.findOneWidgetById(query.data.sourceId) : null;

    const statBot = await statBotService.findStatBotByUser(identity.user);
    const obj = {
      type: "print",
      requestId: query.data.requestId,
      host: req.get("host") || "",
      origin: req.get("origin") || "",
      referer: identity.referer,
      userAgent: identity.userAgent,
      user: identity.user,
      createdAt: new Date(),
      tag: query.data.tracker,
      source: query.data.sourceId ? "widget" : "jstag",
      sourceId: query.data.sourceId,
      sourceName: source && source.name,

      missionId: mission.id,
      toPublisherId: mission.publisherId,
      toPublisherName: mission.publisherName || "",

      fromPublisherId: fromPublisher.id,
      fromPublisherName: fromPublisher.name,

      isBot: statBot ? true : false,
    } as StatEventRecord;

    const printId = await statEventService.createStatEvent(obj);

    res.status(200).send({ ok: true, data: { ...obj, _id: printId } });
  } catch (error: any) {
    captureException(error);
    return res.status(500).send({ ok: false, code: SERVER_ERROR });
  }
});

export default router;
