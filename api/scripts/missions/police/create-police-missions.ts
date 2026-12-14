/**
 * Crée (ou met à jour) 1 mission "Réserve de la Police nationale" (DGPN) par région,
 * avec pour adresses les villes des commissariats (dataset data.gouv.fr).
 * Toutes les missions sont portées par un publisher unique.
 *
 * Usage :
 *   npx ts-node -r tsconfig-paths/register scripts/missions/police/create-police-missions.ts --env <prod|sandbox|staging|local> [--dry-run]
 */

import dotenv from "dotenv";

dotenv.config();

import { DEPARTMENTS } from "@/constants/departments";
import { prisma } from "@/db/postgres";
import { slugify } from "@/utils/string";
import { DESCRIPTION_DGPN } from "./data";

// Publisher "Police nationale (DGPN)" — cf. spec
const PUBLISHER_ID = "65f07ba338b232a6341ed1e2";

const API_URLS: Record<string, string> = {
  prod: "https://api.api-engagement.beta.gouv.fr",
  sandbox: "https://api.bac-a-sable.api-engagement.beta.gouv.fr",
  staging: "https://api.api-engagement-dev.fr",
  local: "http://localhost:3002",
};

const CLIENT_ID_PREFIX = "dgpn-reserve-police-nationale";

// "Liste des services de police accueillant du public" (export-pn.csv) — URL stable, toujours la dernière version
const COMMISSARIATS_CSV_URL = "https://www.data.gouv.fr/api/1/datasets/r/2cb2f356-42b2-4195-a35c-d4e4d986c62b";

const MISSION_IMAGE = "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQN0FUbhz90IKhzd0hf16b0xCORFc42P5E-_Uv7yLQ_xCEkR619TyWkqc5_&s=10";
const ORGANIZATION_LOGO =
  "https://www.interieur.gouv.fr/var/miomcti/storage/images/media/police-nationale/images/logo-police-nationale-500-px/270879-2-fre-FR/Logo-police-nationale-500-px.jpg";

// Régions qui ne prennent pas "en" dans le titre
const REGION_PREPOSITIONS: Record<string, string> = {
  "Grand Est": "dans le",
  "Hauts-de-France": "dans les",
  "Pays de la Loire": "dans les",
  "La Réunion": "à",
  Mayotte: "à",
};

const buildTitle = (region: string) => `Je deviens réserviste de la Police nationale ${REGION_PREPOSITIONS[region] ?? "en"} ${region}`;

type Address = {
  city: string;
  postalCode: string;
  departmentCode: string;
  departmentName: string;
  region: string;
  country: "FR";
  location: { lat: number; lon: number };
};

/** Adresses des commissariats par région, dédoublonnées par ville + code postal. */
async function loadAddressesByRegion(): Promise<Map<string, Address[]>> {
  const response = await fetch(COMMISSARIATS_CSV_URL);
  if (!response.ok) {
    throw new Error(`Téléchargement du CSV des commissariats impossible : HTTP ${response.status}`);
  }
  // CSV séparé par ";", toutes les valeurs entre guillemets, sans ";" dans les valeurs
  const [header, ...lines] = (await response.text())
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(";").map((v) => v.replace(/^"|"$/g, "").trim()));

  const column = (name: string) => {
    const index = header.indexOf(name);
    if (index === -1) {
      throw new Error(`Colonne "${name}" absente du CSV des commissariats`);
    }
    return index;
  };
  const [dept, zip, commune, lon, lat] = ["departement", "code_postal", "commune", "geocodage_x_GPS", "geocodage_y_GPS"].map(column);

  const regions = new Map<string, Map<string, Address>>();
  for (const cols of lines) {
    const department = DEPARTMENTS[cols[dept] as keyof typeof DEPARTMENTS];
    // "Paris 19", "Paris 1e", "MARSEILLE 02" → "Paris", "Marseille" (le code postal garde l'arrondissement)
    const city = cols[commune]?.replace(/^(paris|lyon|marseille) \d.*$/i, (_, name: string) => name[0].toUpperCase() + name.slice(1).toLowerCase());
    const location = { lat: parseFloat(cols[lat]), lon: parseFloat(cols[lon]) };
    if (!department || !city || !cols[zip] || !Number.isFinite(location.lat) || !Number.isFinite(location.lon)) {
      console.warn(`⚠️  Ligne ignorée (département "${cols[dept]}", commune "${cols[commune]}")`);
      continue;
    }
    const [departmentName, region] = department;
    const addresses = regions.get(region) ?? new Map<string, Address>();
    // "Evreux" et "Évreux" sont la même ville : on garde la version accentuée
    const key = `${slugify(city)}|${cols[zip]}`;
    if (!addresses.has(key) || /[À-ÿ]/.test(city)) {
      addresses.set(key, { city, postalCode: cols[zip], departmentCode: cols[dept], departmentName, region, country: "FR", location });
    }
    regions.set(region, addresses);
  }
  return new Map([...regions].map(([region, addresses]) => [region, [...addresses.values()]]));
}

function buildMissionPayload(clientId: string, region: string, addresses: Address[]) {
  return {
    clientId,
    addresses,
    title: buildTitle(region),
    description: DESCRIPTION_DGPN,
    type: "volontariat_reserve_operationnelle",
    domain: "service-public-defense-securite",
    activities: ["Secours, Aide", "Prévention, Sensibilisation", "accueil-de-public"],
    tags: ["Police nationale", "Réserve", "Sécurité", "Engagement", "Citoyenneté"],
    audience: ["Adultes"],
    softSkills: ["Sang-froid", "Travail en équipe", "Sens du service", "Rigueur", "Gestion de situations sensibles", "Communication avec le public"],
    romeSkills: ["300355", "404530", "300149", "300361", "300481", "300478"],
    requirements: [
      "Être âgé de 18 à 67 ans",
      "Être de nationalité française",
      "Avoir effectué la JDC",
      "Avoir un casier judiciaire compatible",
      "Être apte médicalement",
      "Réussir un entretien et une formation",
    ],
    schedule: "Quelques jours par mois",
    places: 100,
    remote: "no",
    openToMinors: false,
    reducedMobilityAccessible: false,
    compensationAmount: 74,
    compensationAmountMax: 119,
    compensationUnit: "day",
    compensationType: "gross",
    applicationUrl: "https://demarche.numerique.gouv.fr/dossiers/new?procedure_id=43316",
    organizationName: "Police nationale",
    organizationUrl: "https://www.police-nationale.interieur.gouv.fr",
    organizationDescription:
      "La Police nationale protège la population et garantit la sécurité publique sur l'ensemble du territoire. Les réservistes rejoignent des équipes de policiers professionnels et interviennent principalement sur le terrain, dans un cadre structuré fondé sur le sens du service, le travail en équipe et le respect des règles.",
    organizationActions: ["Secours, Aide", "Prévention, Protection, Sécurité Publique, Sensibilisation", "accueil-de-public"],
    organizationBeneficiaries: ["Tous publics"],
    ...(MISSION_IMAGE ? { image: MISSION_IMAGE } : {}),
    ...(ORGANIZATION_LOGO ? { organizationLogo: ORGANIZATION_LOGO } : {}),
  };
}

async function run() {
  const args = process.argv.slice(2);
  const envFlagIndex = args.indexOf("--env");
  const envArg = args.find((a) => a.startsWith("--env="))?.split("=")[1] ?? (envFlagIndex !== -1 ? args[envFlagIndex + 1] : undefined);
  const isDryRun = args.includes("--dry-run");
  const env = envArg ?? "local";

  if (!API_URLS[env]) {
    console.error(`Environnement inconnu : "${env}". Valeurs possibles : ${Object.keys(API_URLS).join(", ")}`);
    process.exit(1);
  }

  const apiBaseUrl = API_URLS[env];
  console.log(`\n👮  Création des missions Réserve Police nationale — env: ${env}${isDryRun ? " [DRY RUN]" : ""}`);
  console.log(`📡  API : ${apiBaseUrl}\n`);

  const publisher = await prisma.publisher.findFirst({
    where: { id: PUBLISHER_ID, deletedAt: null },
    select: { id: true, name: true, apikey: true, isAnnonceur: true },
  });

  if (!publisher) {
    console.error(`❌ Publisher introuvable en DB : ${PUBLISHER_ID}`);
    process.exit(1);
  }
  if (!publisher.isAnnonceur) {
    console.error(`❌ Publisher "${publisher.name}" (${publisher.id}) n'est pas un annonceur`);
    process.exit(1);
  }
  if (!publisher.apikey) {
    console.error(`❌ Publisher "${publisher.name}" (${publisher.id}) sans API key`);
    process.exit(1);
  }

  console.log(`📋  Publisher : ${publisher.name} (${publisher.id})\n`);

  const regions = await loadAddressesByRegion();
  if (regions.size === 0) {
    console.error("❌ Aucune adresse exploitable dans le CSV des commissariats");
    process.exit(1);
  }
  console.log(`🗺️  ${[...regions.values()].reduce((n, a) => n + a.length, 0)} adresses chargées pour ${regions.size} régions\n`);

  const stats = { created: 0, updated: 0, errors: 0 };

  for (const [region, addresses] of regions) {
    const clientId = `${CLIENT_ID_PREFIX}-${slugify(region)}`;
    const existing = await prisma.mission.findFirst({
      where: { clientId, publisherId: publisher.id, deletedAt: null },
      select: { id: true },
    });

    const method = existing ? "PUT" : "POST";
    const url = existing ? `${apiBaseUrl}/v2/mission/${clientId}` : `${apiBaseUrl}/v2/mission`;

    console.log(`${method === "POST" ? "➕" : "🔄"} [${region}] ${addresses.length} adresses → ${method} ${url}`);

    if (isDryRun) {
      console.log(`   Payload : clientId=${clientId}, titre="${buildTitle(region)}"`);
      method === "POST" ? stats.created++ : stats.updated++;
      continue;
    }

    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", "x-api-key": publisher.apikey },
        body: JSON.stringify(buildMissionPayload(clientId, region, addresses)),
      });

      const body = (await response.json()) as { ok: boolean; data?: { statusCode?: string; statusComment?: string } };

      if (!response.ok || !body.ok) {
        console.error(`   ❌ HTTP ${response.status} :`, JSON.stringify(body));
        stats.errors++;
      } else {
        const statusCode = body.data?.statusCode ?? "?";
        const comment = body.data?.statusComment ? ` (${body.data.statusComment})` : "";
        console.log(`   ✅ ${statusCode}${comment}`);
        method === "POST" ? stats.created++ : stats.updated++;
      }
    } catch (err) {
      console.error(`   ❌ Erreur réseau :`, err);
      stats.errors++;
    }
  }

  console.log(`\n✅ Créées : ${stats.created} — 🔄 Mises à jour : ${stats.updated} — ❌ Erreurs : ${stats.errors}\n`);
  if (stats.errors > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
