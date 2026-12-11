import type { MissionBrowse, MissionMatchItem, MissionMatchUserValue } from "@engagement/dto";
import { API_URL } from "~/services/config";

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

export function formatStartDate(startAt: string | null, duration: number | null): string | null {
  if (!startAt && !duration) return null;
  const parts: string[] = [];
  if (duration != null) parts.push(`${duration} mois`);
  if (startAt) {
    const d = new Date(startAt);
    const prefix = duration != null ? "à" : "À";
    parts.push(`${prefix} partir du ${d.getDate()} ${MONTHS[d.getMonth()]}`);
  }
  return parts.join(" ") || null;
}

const MISSION_TYPE_LABELS: Record<string, string> = {
  benevolat: "Mission de bénévolat",
  volontariat_service_civique: "Mission de Service Civique",
  volontariat: "Mission de volontariat",
  emploi: "Emploi",
  stage: "Stage",
};

export function formatMissionType(type: string | null): string {
  if (!type) return "Mission";
  return MISSION_TYPE_LABELS[type] ?? "Mission";
}

export function formatDeadline(endAt: string | null): string | null {
  if (!endAt) return null;
  const d = new Date(endAt);
  return `Candidatures ouvertes jusqu'au ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/**
 * Construit le lien vers la page détail d'une mission issue des résultats de matching.
 * Propage l'adresse qui a permis le match (`addressId`) afin que la page détail affiche
 * la bonne adresse quand la mission en a plusieurs.
 */
export function buildMissionDetailHref(item: MissionMatchItem, userScoringId?: string): string {
  const base = userScoringId ? `/results/${userScoringId}/missions/${item.mission.id}` : `/missions/${item.mission.id}`;
  const addressId = item.mission.location.addressId;
  return addressId ? `${base}?addressId=${encodeURIComponent(addressId)}` : base;
}

// Lien vers la fiche d'une mission de la liste : sur l'adresse retenue par l'API (la plus proche de la recherche).
export function buildMissionBrowseHref(mission: MissionBrowse): string {
  return mission.addressId ? `/missions/${mission.id}?addressId=${encodeURIComponent(mission.addressId)}` : `/missions/${mission.id}`;
}

/**
 * Ajoute les contextes du quiz et du dernier clic de campagne à une redirection API.
 */
export function buildMissionApplicationHref(applicationUrl: string, userScoringId?: string, cookieHeader = typeof document === "undefined" ? "" : document.cookie): string {
  const originClickId = cookieHeader.match(/(?:^|;\s*)apiengagement=([^;]+)/)?.[1];
  if (!userScoringId && !originClickId) return applicationUrl;

  let url: URL;
  try {
    url = new URL(applicationUrl);
  } catch {
    return applicationUrl;
  }

  // Les fiches CMS peuvent aussi contenir des liens directs vers l'annonceur.
  if (url.origin !== new URL(API_URL).origin || !/^\/r\/[^/]+\/[^/]+$/.test(url.pathname)) return applicationUrl;

  if (userScoringId) url.searchParams.set("user_scoring_id", userScoringId);
  if (originClickId) url.searchParams.set("origin_click_id", originClickId);
  return url.toString();
}

// Clés plates "taxonomie.valeur" des réponses de l'utilisateur, attendues par buildMissionMatchTags.
export function userValueKeysFromScoring(userValues: MissionMatchUserValue[]): Set<string> {
  return new Set(userValues.map((value) => `${value.taxonomyKey}.${value.taxonomyValueKey}`));
}

export function matchResultToBrowseMission(item: MissionMatchItem): MissionBrowse {
  return {
    id: item.mission.id,
    addressId: item.mission.location.addressId,
    title: item.mission.title,
    description: null,
    remote: item.mission.remote,
    city: item.mission.location.city,
    country: null,
    departmentCode: null,
    departmentName: null,
    domain: item.mission.domain,
    domainOriginal: item.mission.domainOriginal ?? null,
    domainLogo: item.mission.media.domainLogo,
    organizationName: item.mission.organizationName,
    organizationLogo: item.mission.media.organizationLogo,
    photo: item.mission.media.photo,
    publisherId: item.mission.publisherId,
    publisherName: item.mission.publisherName,
    publisherLogo: item.mission.media.publisherLogo,
    applicationUrl: null,
    schedule: item.mission.schedule,
    places: null,
    tags: [],
    addresses: [],
    compensation: item.mission.compensation,
  };
}
