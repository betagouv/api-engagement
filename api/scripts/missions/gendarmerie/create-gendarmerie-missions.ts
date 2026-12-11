/**
 * Crée (ou met à jour) 1 mission "Réserve de la Gendarmerie nationale" (DGGN) par région,
 * avec pour adresses les villes des unités de gendarmerie (dataset data.gouv.fr).
 * Toutes les missions sont portées par un publisher unique.
 *
 * Usage :
 *   npx ts-node -r tsconfig-paths/register scripts/missions/gendarmerie/create-gendarmerie-missions.ts --env <prod|sandbox|staging|local> [--dry-run]
 */

import dotenv from "dotenv";

dotenv.config();

import { DEPARTMENTS } from "@/constants/departments";
import { prisma } from "@/db/postgres";
import { slugify } from "@/utils/string";
import { DESCRIPTION_DGGN } from "./data";

// Publisher "Gendarmerie nationale" — cf. spec
const PUBLISHER_ID = "65d770d5c0d3764cbed3ac85";

const API_URLS: Record<string, string> = {
  prod: "https://api.api-engagement.beta.gouv.fr",
  sandbox: "https://api.bac-a-sable.api-engagement.beta.gouv.fr",
  staging: "https://api.api-engagement-dev.fr",
  local: "http://localhost:3002",
};

const CLIENT_ID_PREFIX = "dggn-reserve-gendarmerie-nationale";

// "Liste des unités de gendarmerie accueillant du public" (export-gn.csv) — URL stable, toujours la dernière version
const UNITES_CSV_URL = "https://www.data.gouv.fr/api/1/datasets/r/061a5736-8fc2-4388-9e55-8cc31be87fa0";

const APPLICATION_URL = "https://minotaur.gendarmerie.interieur.gouv.fr/get/contact";
const ORGANIZATION_LOGO = "https://upload.wikimedia.org/wikipedia/commons/a/a7/Gendarmerie_nationale_logo.svg";
const MISSION_IMAGE = "https://www.devenir-gendarme.com/images/Ressourcesimage0/2123-1707207993-1_2/gendarme-reserviste.avif";

// Régions qui ne prennent pas "en" dans le titre
const REGION_PREPOSITIONS: Record<string, string> = {
  "Grand Est": "dans le",
  "Hauts-de-France": "dans les",
  "Pays de la Loire": "dans les",
  "La Réunion": "à",
  Mayotte: "à",
  "Saint-Barthélemy": "à",
  "Saint-Martin": "à",
  "Saint-Pierre-et-Miquelon": "à",
  "Wallis-et-Futuna": "à",
};

const buildTitle = (region: string) => `Je deviens réserviste de la Gendarmerie nationale ${REGION_PREPOSITIONS[region] ?? "en"} ${region}`;

type Address = {
  city: string;
  postalCode: string;
  departmentCode: string;
  departmentName: string;
  region: string;
  country: "FR";
  location?: { lat: number; lon: number };
};

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Adresses des unités de gendarmerie par région, dédoublonnées par ville + code postal. */
async function loadAddressesByRegion(): Promise<Map<string, Address[]>> {
  const response = await fetch(UNITES_CSV_URL);
  if (!response.ok) {
    throw new Error(`Téléchargement du CSV des unités de gendarmerie impossible : HTTP ${response.status}`);
  }
  // CSV séparé par ";", toutes les valeurs entre guillemets, sans ";" dans les valeurs
  const [header, ...lines] = (await response.text())
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(";").map((v) => v.replace(/^"|"$/g, "").trim()));

  const column = (name: string) => {
    const index = header.indexOf(name);
    if (index === -1) {
      throw new Error(`Colonne "${name}" absente du CSV des unités de gendarmerie`);
    }
    return index;
  };
  const [dept, zip, commune, lon, lat] = ["departement", "code_postal", "commune", "geocodage_x_GPS", "geocodage_y_GPS"].map(column);

  // Le CSV contient des coordonnées fausses (0/0, lat et lon inversées…) : on les compare à la médiane du département
  const centers = new Map<string, { lat: number; lon: number }>();
  for (const code of new Set(lines.map((cols) => cols[dept]))) {
    const rows = lines.filter((cols) => cols[dept] === code && Number.isFinite(parseFloat(cols[lat])) && Number.isFinite(parseFloat(cols[lon])));
    if (rows.length > 0) {
      centers.set(code, { lat: median(rows.map((cols) => parseFloat(cols[lat]))), lon: median(rows.map((cols) => parseFloat(cols[lon]))) });
    }
  }
  // 20° de marge : la Polynésie française est très étendue
  const isPlausible = (code: string, point: { lat: number; lon: number }) => {
    const center = centers.get(code);
    return !!center && Math.abs(point.lat - center.lat) < 20 && Math.abs(point.lon - center.lon) < 20;
  };

  const regions = new Map<string, Map<string, Address>>();
  for (const cols of lines) {
    const department = DEPARTMENTS[cols[dept] as keyof typeof DEPARTMENTS];
    // "Paris 19", "Paris 1e", "MARSEILLE 02" → "Paris", "Marseille" (le code postal garde l'arrondissement)
    const city = cols[commune]?.replace(/^(paris|lyon|marseille) \d.*$/i, (_, name: string) => name[0].toUpperCase() + name.slice(1).toLowerCase());
    if (!department || !city || !cols[zip]) {
      console.warn(`⚠️  Ligne ignorée (département "${cols[dept]}", commune "${cols[commune]}")`);
      continue;
    }
    const [departmentName, region] = department;
    const point = { lat: parseFloat(cols[lat]), lon: parseFloat(cols[lon]) };
    // Lat/lon inversées : on les remet à l'endroit. Sinon, sans coordonnées, l'API géocode la ville.
    const location = [point, { lat: point.lon, lon: point.lat }].find((p) => isPlausible(cols[dept], p));
    if (!location) {
      console.warn(`⚠️  Coordonnées ignorées pour "${city}" (${cols[zip]}) : lat=${cols[lat]}, lon=${cols[lon]}`);
    }
    const addresses = regions.get(region) ?? new Map<string, Address>();
    const key = `${city.toLowerCase()}|${cols[zip]}`;
    if (!addresses.get(key)?.location) {
      addresses.set(key, { city, postalCode: cols[zip], departmentCode: cols[dept], departmentName, region, country: "FR", ...(location ? { location } : {}) });
    }
    regions.set(region, addresses);
  }
  return new Map([...regions].map(([region, addresses]) => [region, [...addresses.values()]]));
}

function buildMissionPayload(clientId: string, region: string, addresses: Address[]) {
  const now = new Date().toISOString();

  return {
    clientId,
    addresses,
    title: buildTitle(region),
    description: DESCRIPTION_DGGN,
    type: "volontariat_reserve_operationnelle",
    domain: "service-public-defense-securite",
    activities: ["Sécurité", "Prévention", "Protection", "Police", "Citoyenneté", "Patrouille", "Sécurisation d'évènements", "Accueil du public", "Intervention"],
    tags: ["Gendarmerie", "Réserve", "Sécurité", "Citoyenneté", "Protection"],
    audience: ["Adultes"],
    softSkills: ["Esprit d'équipe", "Rigueur", "Sang-froid", "Sens du service", "Sens des responsabilités", "Autonomie"],
    romeSkills: ["300355", "404530", "300149", "300361", "300481", "300478"],
    requirements: ["Nationalité française", "17 à 45 ans", "JDC effectuée", "Apte physiquement"],
    schedule: "Quelques jours par mois",
    places: 100,
    remote: "no",
    openToMinors: true,
    reducedMobilityAccessible: false,
    closeToTransport: true,
    compensationAmount: 60,
    compensationAmountMax: 130,
    compensationUnit: "day",
    compensationType: "gross",
    applicationUrl: APPLICATION_URL,
    postedAt: now,
    startAt: now,
    organizationName: "Gendarmerie nationale",
    organizationUrl: "https://www.gendarmerie.interieur.gouv.fr",
    organizationDescription: "La Gendarmerie nationale assure des missions de sécurité publique, de maintien de l'ordre et de police judiciaire sur l'ensemble du territoire.",
    organizationActions: ["Prévention", "Protection", "Sécurité publique", "Intervention", "Accueil du public"],
    organizationBeneficiaries: ["Tous publics"],
    organizationLogo: ORGANIZATION_LOGO,
    ...(MISSION_IMAGE ? { image: MISSION_IMAGE } : {}),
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
  console.log(`\n👮  Création des missions Réserve Gendarmerie nationale — env: ${env}${isDryRun ? " [DRY RUN]" : ""}`);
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
    console.error("❌ Aucune adresse exploitable dans le CSV des unités de gendarmerie");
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
