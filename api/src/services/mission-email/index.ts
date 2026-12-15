import { randomUUID } from "node:crypto";

import { API_URL, PLATEFORM_URL } from "@/config";
import { captureException } from "@/error";
import { missionMatchingResultRepository } from "@/repositories/mission-matching-result";
import { userScoringRepository } from "@/repositories/user-scoring";
import { asyncTaskBus } from "@/services/async-task";
import { sendTemplate, TEMPLATE_IDS } from "@/services/brevo";
import { buildNewsletterContactParams } from "@/services/brevo/newsletter";
import { CURRENT_MATCHING_ENGINE_VERSION, MATCHING_ENGINE_VERSIONS } from "@/services/matching-engine/config";
import type { MissionMatchingResultItem } from "@/services/matching-engine/types";
import { missionService } from "@/services/mission";
import { statEventService } from "@/services/stat-event";
import {
  buildMissionBrowseTags,
  buildMissionMatchTags,
  getDomainLabel,
  type MissionCardInfo,
  type MissionEmailSkipReason,
  type SendMissionEmailRequest,
  type SignupSource,
} from "@engagement/dto";
import { getMissionCardTag, TAXONOMY } from "@engagement/taxonomy";

import { buildAnswersContentHtml, buildListMissionCardsParams, buildSavedMissionContentHtml, type MissionContent } from "./mission-content";
import {
  addMissionEmailTracking,
  getMissionEmailUtms,
  MISSION_BUTTON_CONTENT,
  MISSION_CARD_CONTENT,
  MISSIONS_LISTING_CAMPAIGN,
  SINGLE_MISSION_CAMPAIGN,
  type MissionEmailCampaign,
  type MissionEmailContent,
} from "./tracking";

const USER_SCORING_EMAIL_MISSION_LIMIT = 6;

export const MISSION_EMAIL_SKIP_REASONS = {
  NO_MATCHING_RESULT: "NO_MATCHING_RESULT",
  MISSION_NOT_FOUND: "MISSION_NOT_FOUND",
} as const satisfies Record<MissionEmailSkipReason, MissionEmailSkipReason>;

type EmailMission = {
  id: string;
  title: string;
  compensationAmount?: number | null;
  compensationAmountMax?: number | null;
  compensationUnit?: string | null;
  remote?: string | null;
  schedule?: string | null;
  domain?: string | null;
  domainLogo?: string | null;
  organizationLogo?: string | null;
  publisherLogo?: string | null;
  publisherName?: string | null;
  city?: string | null;
};

type SendMissionEmailResult = { status: "sent" } | { status: "skipped"; reason: MissionEmailSkipReason } | { status: "failed" } | { status: "forbidden" } | { status: "not_found" };

const extractMissionMatchingResultItems = (results: unknown): MissionMatchingResultItem[] => {
  if (!Array.isArray(results)) {
    return [];
  }

  return results
    .map((item): MissionMatchingResultItem | null => {
      if (typeof item !== "object" || item === null || !("missionScoringId" in item) || typeof item.missionScoringId !== "string" || item.missionScoringId.length === 0) {
        return null;
      }

      return {
        missionScoringId: item.missionScoringId,
        missionAddressId: "missionAddressId" in item && typeof item.missionAddressId === "string" ? item.missionAddressId : null,
        // Scores par taxonomie du snapshot : ils ordonnent les tags de matching des cartes, comme sur la page résultats.
        taxonomyScores: "taxonomyScores" in item && typeof item.taxonomyScores === "object" && item.taxonomyScores !== null ? item.taxonomyScores : {},
      };
    })
    .filter((item): item is MissionMatchingResultItem => item !== null)
    .slice(0, USER_SCORING_EMAIL_MISSION_LIMIT);
};

const buildMissionEmailUrl = (missionId: string, publisherId: string, userScoringId?: string, signupSource?: SignupSource) => {
  const url = new URL(`/r/email/${encodeURIComponent(missionId)}/${encodeURIComponent(publisherId)}`, API_URL);
  if (userScoringId) {
    url.searchParams.set("user_scoring_id", userScoringId);
  }
  if (signupSource) {
    url.searchParams.set("email_source", signupSource);
  }
  return url.toString();
};

// Lien « voir mes résultats » : les UTM sont repris par le tracking de la plateforme (PostHog), ce qui mesure les clics depuis l'email.
// Sans scoring (envoi d'une mission depuis une landing), on renvoie vers la liste des missions.
const buildResultsUrl = (userScoringId: string | undefined, campaign: MissionEmailCampaign) => {
  const url = new URL(userScoringId ? `/results/${userScoringId}` : "/missions", PLATEFORM_URL);
  return addMissionEmailTracking(url, campaign);
};

const toMissionCardInfo = (mission: EmailMission): MissionCardInfo => ({
  remote: mission.remote ?? null,
  city: mission.city ?? null,
  schedule: mission.schedule ?? null,
  compensation: { amount: mission.compensationAmount ?? null, amountMax: mission.compensationAmountMax ?? null, unit: mission.compensationUnit ?? null },
});

const buildMissionEmailItem = (mission: EmailMission, tags: string[], url: string): MissionContent => ({
  id: mission.id,
  title: mission.title,
  imageUrl: mission.domainLogo || mission.organizationLogo || mission.publisherLogo || "",
  domainLabel: getDomainLabel(mission.domain ?? null) ?? "",
  tags,
  publisherLogo: mission.publisherLogo ?? "",
  publisherName: mission.publisherName ?? "",
  url,
});

// Mêmes tags que la page résultats (buildMissionMatchTags). Le snapshot ne garde pas le score géo : la ville n'y
// remonte donc que par les tags standards, quand le matching produit moins de 5 tags.
const buildMissionMatchingEmailParams = async (
  userScoringId: string,
  publisherId: string,
  userValueKeys: ReadonlySet<string>,
  signupSource?: SignupSource
): Promise<MissionContent[] | null> => {
  // Même version figée que la page résultats : un ancien scoring n'a que son ancien snapshot (ex. m1),
  // pas celui de la version courante. Lire CURRENT renverrait null → email jamais envoyé.
  const version = (await missionMatchingResultRepository.findEarliestVersion(userScoringId)) ?? CURRENT_MATCHING_ENGINE_VERSION;
  const matchingResult = await missionMatchingResultRepository.findLatestForUserScoringVersion(userScoringId, version);
  if (!matchingResult) {
    return null;
  }

  const matchingItems = extractMissionMatchingResultItems(matchingResult.results);
  if (matchingItems.length === 0) {
    return null;
  }

  // Cette version ignore-t-elle l'adresse des missions remote=full/local ? (aligné sur le moteur / l'API)
  const ignoreRemoteAddress = MATCHING_ENGINE_VERSIONS[version].remoteFullGeoScore != null || MATCHING_ENGINE_VERSIONS[version].remoteLocalGeoScore != null;
  const missions = await missionMatchingResultRepository.findMissionsByMatchingResultItems(matchingItems, ignoreRemoteAddress);
  const missionsByScoringId = new Map(missions.map((item) => [item.missionScoringId, item]));
  const emailItems: MissionContent[] = [];
  for (const matchingItem of matchingItems) {
    const matchedMission = missionsByScoringId.get(matchingItem.missionScoringId);
    if (!matchedMission) {
      continue;
    }
    const { mission, values } = matchedMission;
    const match = { taxonomyScores: matchingItem.taxonomyScores as Record<string, number>, values, geoScore: null };
    const tags = buildMissionMatchTags(match, toMissionCardInfo(mission), userValueKeys, getMissionCardTag);
    emailItems.push(buildMissionEmailItem(mission, tags, buildMissionEmailUrl(mission.id, publisherId, userScoringId, signupSource)));
  }

  return emailItems.length > 0 ? emailItems : null;
};

const normalizeMissionIds = (missionIds: string[]) => {
  return Array.from(new Set(missionIds)).slice(0, USER_SCORING_EMAIL_MISSION_LIMIT);
};

const buildMissionIdsEmailParams = async (missionIds: string[], publisherId: string, userScoringId?: string, signupSource?: SignupSource): Promise<MissionContent[] | null> => {
  const uniqueMissionIds = normalizeMissionIds(missionIds);
  const missions = await missionService.findMissionsByIds(uniqueMissionIds);
  const missionsById = new Map(missions.map((mission) => [mission.id, mission]));
  const orderedMissions = uniqueMissionIds.map((missionId) => missionsById.get(missionId)).filter((mission): mission is NonNullable<typeof mission> => Boolean(mission));

  if (orderedMissions.length === 0) {
    return null;
  }

  // Hors matching (mission sauvegardée, sélection depuis une landing) : lieu, rythme et indemnité, comme sur le site.
  return orderedMissions.map((mission) =>
    buildMissionEmailItem(mission, buildMissionBrowseTags(toMissionCardInfo(mission)), buildMissionEmailUrl(mission.id, publisherId, userScoringId, signupSource))
  );
};

export const buildMissionEmailParams = async (params: {
  publisherId: string;
  userScoringId?: string;
  missionIds?: string[];
  signupSource?: SignupSource;
  userValueKeys?: ReadonlySet<string>;
}): Promise<MissionContent[] | null> => {
  if (params.missionIds?.length) {
    return buildMissionIdsEmailParams(params.missionIds, params.publisherId, params.userScoringId, params.signupSource);
  }

  if (!params.userScoringId) {
    return null;
  }
  return buildMissionMatchingEmailParams(params.userScoringId, params.publisherId, params.userValueKeys ?? new Set(), params.signupSource);
};

// Questions du quiz rappelées dans « Tu nous as dit », dans l'ordre du parcours.
const EMAIL_ANSWER_TAXONOMIES = ["motivation_recherche", "rythme", "domaine_engagement", "activite"] as const;

// Une puce pour l'adresse recherchée, puis une puce par question avec les libellés choisis, dans l'ordre de la taxonomie.
export const buildQuizAnswers = (address: string | null, values: Array<{ taxonomyKey: string | null; valueKey: string | null }>) => {
  const answers = address ? [`Rechercher des missions à ${address}`] : [];
  for (const taxonomyKey of EMAIL_ANSWER_TAXONOMIES) {
    const selectedValueKeys = new Set(values.filter((value) => value.taxonomyKey === taxonomyKey).map((value) => value.valueKey));
    const taxonomyValues = Object.entries(TAXONOMY[taxonomyKey].values as Record<string, { label: string }>);
    const labels = taxonomyValues.filter(([valueKey]) => selectedValueKeys.has(valueKey)).map(([, value]) => `“${value.label}”`);
    if (labels.length > 0) {
      answers.push(labels.join(", "));
    }
  }
  return answers;
};

export const getMissionEmailSkipReason = (missionIds?: string[]): MissionEmailSkipReason => {
  return missionIds?.length ? MISSION_EMAIL_SKIP_REASONS.MISSION_NOT_FOUND : MISSION_EMAIL_SKIP_REASONS.NO_MATCHING_RESULT;
};

// Le rattachement au quiz est enregistré côté serveur, indépendamment du consentement au tracking web.
const recordEmailRequest = async (input: SendMissionEmailRequest, campaign: MissionEmailCampaign, createdAt: Date, status: "sent" | "failed" | "skipped") => {
  try {
    await statEventService.createStatEvent({
      _id: randomUUID(),
      type: "print",
      source: "email",
      sourceId: "",
      sourceName: "email",
      origin: "",
      referer: "",
      userAgent: "",
      host: "",
      createdAt,
      fromPublisherId: input.publisherId,
      toPublisherId: input.publisherId,
      isBot: false,
      isHuman: false,
      status: undefined,
      customAttributes: {
        ...getMissionEmailUtms(campaign),
        email_event: "send_request",
        email_status: status,
        ...(input.userScoringId ? { user_scoring_id: input.userScoringId } : {}),
        ...(input.signupSource ? { email_source: input.signupSource } : {}),
      },
    });
  } catch (error) {
    captureException(error);
  }
};

export const sendMissionEmail = async (input: SendMissionEmailRequest): Promise<SendMissionEmailResult> => {
  let missionAlertEnabled = false;
  if (input.userScoringId) {
    const userScoring = await userScoringRepository.findById(input.userScoringId);
    if (!userScoring) {
      return { status: "not_found" };
    }

    if (!input.distinctId || !userScoring.distinctId || userScoring.distinctId !== input.distinctId) {
      return { status: "forbidden" };
    }
    missionAlertEnabled = userScoring.missionAlertEnabled;
  }

  // Inscription Brevo depuis le quiz (scoring) ou depuis un point d'entrée identifié, même sans scoring
  // (ex. cœur d'une carte sur une landing).
  if (input.userScoringId || input.signupSource) {
    const contact = buildNewsletterContactParams({
      email: input.email,
      publisherId: input.publisherId,
      distinctId: input.distinctId,
      userScoringId: input.userScoringId,
      missionAlertEnabled,
      signupSource: input.signupSource,
    });

    if (!contact) {
      return { status: "failed" };
    }
    try {
      await asyncTaskBus.publish({ type: "brevo.contact-sync", payload: contact });
    } catch {
      // Le bus journalise l'échec de publication ; l'envoi transactionnel peut continuer.
    }
  }

  const singleMission = input.missionIds?.length === 1;
  const campaign = singleMission ? SINGLE_MISSION_CAMPAIGN : MISSIONS_LISTING_CAMPAIGN;
  const requestedAt = new Date();

  // Sans scoring (envoi depuis une landing), pas de réponses à rappeler, de ville ni de tags de matching.
  const emailContext = input.userScoringId ? await userScoringRepository.findEmailContext(input.userScoringId) : null;
  const scoringValues = emailContext?.values ?? [];

  const missionItems = await buildMissionEmailParams({
    publisherId: input.publisherId,
    userScoringId: input.userScoringId,
    missionIds: input.missionIds,
    signupSource: input.signupSource,
    userValueKeys: new Set(scoringValues.map((value) => `${value.taxonomyKey}.${value.valueKey}`)),
  });

  if (!missionItems) {
    await recordEmailRequest(input, campaign, requestedAt, "skipped");
    return { status: "skipped", reason: getMissionEmailSkipReason(input.missionIds) };
  }

  // Une seule mission demandée (cœur d'une carte, fiche mission) : grande carte, dont l'encadré et le bouton
  // « Voir la mission » pointent vers la mission avec un utm_content distinct. Sinon : la sélection de résultats en grille.
  if (singleMission) {
    const [missionItem] = missionItems;
    const mission = { ...missionItem, url: addMissionEmailTracking(new URL(missionItem.url), campaign, MISSION_CARD_CONTENT) };
    const missionButtonUrl = addMissionEmailTracking(new URL(missionItem.url), campaign, MISSION_BUTTON_CONTENT);
    const savedResult = await sendTemplate(TEMPLATE_IDS.TTM_MISSION_SAVED, {
      emailTo: [input.email],
      params: {
        contentHtml: buildSavedMissionContentHtml(mission, missionButtonUrl),
        missionUrl: missionButtonUrl,
        missionTitle: mission.title,
        publisherName: mission.publisherName,
      },
      tags: ["mission-saved"],
    });
    await recordEmailRequest(input, campaign, requestedAt, savedResult.ok ? "sent" : "failed");
    return savedResult.ok ? { status: "sent" } : { status: "failed" };
  }

  // Chaque carte porte son numéro (carte-mission-1 à carte-mission-6) pour distinguer les clics selon la position.
  const missions = missionItems.map((mission, index) => ({
    ...mission,
    url: addMissionEmailTracking(new URL(mission.url), campaign, `carte-mission-${index + 1}` as MissionEmailContent),
  }));

  // Les réponses neutres (« peu importe », « une cause qui me tient à cœur »…) ne sont pas enregistrées : elles ne sont pas rappelées.
  const answers = buildQuizAnswers(emailContext?.geo?.address ?? null, scoringValues);
  const emailResult = await sendTemplate(TEMPLATE_IDS.TTM_MISSIONS_LISTING, {
    emailTo: [input.email],
    params: {
      ...buildListMissionCardsParams(missions),
      answersHtml: buildAnswersContentHtml(answers),
      city: emailContext?.geo?.city ?? "",
      missionCount: missions.length,
      resultUrl: buildResultsUrl(input.userScoringId, campaign),
    },
    tags: ["user-scoring", "mission-matching-results"],
  });
  await recordEmailRequest(input, campaign, requestedAt, emailResult.ok ? "sent" : "failed");
  return { status: emailResult.ok ? "sent" : "failed" };
};
