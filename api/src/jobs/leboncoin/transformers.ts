import { PUBLISHER_IDS } from "@/config";
import { ACTIVITY_OCCUPATION, DEFAULT_BUSINESS_SECTOR, DepartmentChefLieu, DEPARTMENTS, DOMAIN_BUSINESS_SECTOR, LEBONCOIN_USER_IDS } from "@/jobs/leboncoin/config";
import { LeboncoinOffer } from "@/jobs/leboncoin/types";
import { buildScTitle, stripHtml, truncate, truncateAtWord } from "@/jobs/leboncoin/utils";
import { MissionRecord } from "@/types/mission";
import { getMissionTrackedApplicationUrl } from "@/utils";

export type Dispositif = keyof typeof LEBONCOIN_USER_IDS;

const SC_ELIGIBILITY =
  "Conditions d'éligibilité\n\n" +
  "Pour postuler à un Service Civique, vous devez obligatoirement :\n\n" +
  "• Avoir 16 à 25 ans (jusqu'à 30 ans, pour les personnes en situation de handicap)\n" +
  "• Être ressortissant français, UE (ou hors UE avec titre de séjour valide)\n\n" +
  "L'indemnité mensuelle s'élève à 619,83 € nets (non imposable), avec une majoration possible selon votre situation. " +
  "Le Service Civique permet de réaliser des missions dans différents domaines d'actions, pour se sentir utile, acquérir des compétences ou se découvrir.";

const SPV_BUSINESS_SECTOR = 7; // Services publics & administrations
const SPV_OCCUPATION = 6; // Sécurité / Défense / Gardiennage
const TITLE_MAX_LENGTH = 100;
const DESCRIPTION_MAX_LENGTH = 9500;
const COMPANY_NAME_MAX_LENGTH = 50;
const CLIENT_REFERENCE_MAX_LENGTH = 30;
const REMOTE_TITLE_PREFIX = "[À distance] ";
const REMOTE_LOCATION = { city: "Paris", zip_code: "75001", country: "FR" };
// Métropole (01–95, Corse comprise), Guadeloupe, Martinique, Guyane et La Réunion (971–974).
const LEBONCOIN_POSTAL_CODE = /^(?:0[1-9]\d{3}|[1-8]\d{4}|9[0-5]\d{3}|97[1-4]\d{2})$/;

/** Mission entièrement à distance (pas de lieu physique). */
function isRemote(mission: MissionRecord): boolean {
  return mission.remote === "full";
}

// Champs constants par dispositif (contract_type et time.type en texte, cf. flux d'exemple leboncoin).
const DISPOSITIF_CONFIG: Record<Dispositif, { contractType: string; timeType: string }> = {
  "service-civique": { contractType: "Stage", timeType: "Temps plein ou temps partiel" },
  spv: { contractType: "Bénévolat", timeType: "Temps partiel" },
  jva: { contractType: "Bénévolat", timeType: "Temps partiel" },
};

/** Chef-lieu d'un département diffusable de la mission SPV, ou null. */
function spvDepartment(mission: MissionRecord): (DepartmentChefLieu & { code: string }) | null {
  const address = mission.addresses.find((a) => a.departmentCode && LEBONCOIN_POSTAL_CODE.test(DEPARTMENTS[a.departmentCode]?.zipCode ?? ""));
  const code = address?.departmentCode;
  return code ? { code, ...DEPARTMENTS[code] } : null;
}

/**
 * SPV : toujours le chef-lieu du département. Mission à distance : Paris 75001.
 * Autres : la première adresse avec une ville et un code postal dans le périmètre Leboncoin.
 */
function resolveLocation(mission: MissionRecord, dispositif: Dispositif): LeboncoinOffer["location"] | null {
  if (dispositif === "spv") {
    const dept = spvDepartment(mission);
    return dept ? { city: dept.city, zip_code: dept.zipCode, country: "FR" } : null;
  }
  if (isRemote(mission)) {
    return { ...REMOTE_LOCATION };
  }
  for (const address of mission.addresses) {
    const city = address.city?.trim();
    const postalCode = address.postalCode?.trim();
    if (city && postalCode && LEBONCOIN_POSTAL_CODE.test(postalCode)) {
      return { city, zip_code: postalCode, country: "FR" };
    }
  }
  return null;
}

function baseTitle(mission: MissionRecord, dispositif: Dispositif): string {
  if (dispositif === "service-civique") {
    return buildScTitle(mission.title);
  }
  if (dispositif === "spv") {
    const dept = spvDepartment(mission);
    return dept ? `Volontariat Sapeur-Pompier - ${dept.name}` : mission.title;
  }
  return mission.title;
}

/** Titre du dispositif, préfixé de "[À distance] " si la mission est entièrement à distance, ≤ 100 caractères. */
function resolveTitle(mission: MissionRecord, dispositif: Dispositif): string {
  const base = baseTitle(mission, dispositif);
  const full = isRemote(mission) ? `${REMOTE_TITLE_PREFIX}${base}` : base;
  return truncateAtWord(full, TITLE_MAX_LENGTH);
}

function resolveDescription(mission: MissionRecord, dispositif: Dispositif): string {
  if (dispositif === "service-civique") {
    const intro = mission.organizationName ? `Mission de service civique proposée par ${mission.organizationName}.\n\n` : "";
    return `${intro}${mission.description ?? ""}\n\n${SC_ELIGIBILITY}`.trim();
  }
  // `description` peut être aplati (sans \n) : on repart de `descriptionHtml` (vide pour certains imports XML).
  return stripHtml(mission.descriptionHtml) || stripHtml(mission.description);
}

function resolveBusinessSector(mission: MissionRecord, dispositif: Dispositif): number {
  if (dispositif === "spv") {
    return SPV_BUSINESS_SECTOR;
  }
  return DOMAIN_BUSINESS_SECTOR[mission.domain ?? ""] ?? DEFAULT_BUSINESS_SECTOR;
}

function resolveOccupation(mission: MissionRecord, dispositif: Dispositif): number | undefined {
  if (dispositif === "spv") {
    return SPV_OCCUPATION;
  }
  const haystack = mission.activities.join(" ").toLowerCase();
  for (const { keywords, code } of ACTIVITY_OCCUPATION) {
    if (keywords.some((keyword) => haystack.includes(keyword))) {
      return code;
    }
  }
  return undefined;
}

/**
 * Transforme une mission en offre leboncoin selon le dispositif (Service Civique / SPV / JVA).
 * Retourne null si la mission n'a pas de localisation diffusable ou de description.
 */
export function missionToOffer(mission: MissionRecord, dispositif: Dispositif): LeboncoinOffer | null {
  const location = resolveLocation(mission, dispositif);
  if (!location) {
    return null;
  }

  const description = resolveDescription(mission, dispositif);
  if (!description) {
    return null;
  }
  // Réserve une place pour l'ellipse et évite de couper un caractère Unicode en deux.
  const boundedDescription =
    description.length > DESCRIPTION_MAX_LENGTH ? `${truncate(description, DESCRIPTION_MAX_LENGTH - 1).replace(/[\uD800-\uDBFF]$/u, "").trimEnd()}…` : description;

  const config = DISPOSITIF_CONFIG[dispositif];
  return {
    user_id: LEBONCOIN_USER_IDS[dispositif],
    partner_unique_reference: mission.id,
    title: resolveTitle(mission, dispositif),
    description: boundedDescription,
    contract_type: config.contractType,
    application: { mode: "URL", contact: getMissionTrackedApplicationUrl(mission, PUBLISHER_IDS.LEBONCOIN) },
    location,
    time: { type: config.timeType },
    company: mission.organizationName ? truncate(mission.organizationName, COMPANY_NAME_MAX_LENGTH) : undefined,
    logo: mission.organizationLogo || undefined, // logo du partenaire
    client_reference: mission.clientId ? truncate(mission.clientId, CLIENT_REFERENCE_MAX_LENGTH) : undefined,
    business_sector: resolveBusinessSector(mission, dispositif),
    occupation: resolveOccupation(mission, dispositif),
    pictures: mission.domainLogo ? { picture: [mission.domainLogo] } : undefined, // image de la mission
  };
}
