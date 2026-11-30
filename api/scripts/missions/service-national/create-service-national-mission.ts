/**
 * Crée (ou met à jour) la mission nationale "Appelé du Service national" (ministère des Armées).
 *
 * UNE seule mission, portée par un publisher unique, avec toutes les implantations en adresses.
 *
 * Prérequis : create-service-national-publisher.ts
 *
 * Usage :
 *   npx ts-node -r tsconfig-paths/register scripts/missions/service-national/create-service-national-mission.ts --env <prod|staging|local> [--dry-run]
 */

import dotenv from "dotenv";

dotenv.config();

import { BUCKET_NAME, SCW_HOST } from "@/config";
import { prisma } from "@/db/postgres";
import { loadAddresses } from "./addresses";
import { DESCRIPTION_SN } from "./data";
import { PUBLISHER_ID } from "./publisher";

const API_URLS: Record<string, string> = {
  prod: "https://api.api-engagement.beta.gouv.fr",
  sandbox: "https://api.bac-a-sable.api-engagement.beta.gouv.fr",
  staging: "https://api.api-engagement-dev.fr",
  local: "http://localhost:3002",
};

const CLIENT_ID = "service-national-appele";

// Images déposées par create-service-national-publisher.ts
const IMAGES_URL = `https://${BUCKET_NAME}.${SCW_HOST.replace("https://", "")}/publishers/${PUBLISHER_ID}`;
const MISSION_IMAGE = `${IMAGES_URL}/service-national.png`;
const ORGANIZATION_LOGO = `${IMAGES_URL}/logo.webp`;
const SERVICE_NATIONAL_URL = "https://www.defense.gouv.fr/nous-rejoindre/service-national";

function buildMissionPayload() {
  return {
    clientId: CLIENT_ID,
    title: "Je rejoins les appelés du Service national",
    description: DESCRIPTION_SN,
    type: "appele_service_national",
    domain: "service-public-defense-securite",
    activities: ["Protection", "Soutien", "Expertise"],
    audience: ["Étudiants en césure", "Jeunes actifs", "Demandeurs d'emploi"],
    requirements: ["Avoir entre 18 et 25 ans", "Avoir effectué sa journée de mobilisation (ex-JDC)", "Être apte médicalement"],
    schedule: "10 mois à temps plein",
    places: 4000,
    remote: "no",
    openToMinors: false,
    compensationAmount: 800,
    compensationUnit: "month",
    compensationType: "gross",
    applicationUrl: SERVICE_NATIONAL_URL,
    image: MISSION_IMAGE,
    organizationLogo: ORGANIZATION_LOGO,
    organizationName: "Ministère des Armées",
    organizationUrl: SERVICE_NATIONAL_URL,
    organizationDescription: "Ministère des Armées",
    organizationType: "Ministère régalien",
    addresses: loadAddresses(),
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
  console.log(`\n🎖️  Création de la mission Service national — env: ${env}${isDryRun ? " [DRY RUN]" : ""}`);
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

  const existing = await prisma.mission.findFirst({
    where: { clientId: CLIENT_ID, publisherId: publisher.id, deletedAt: null },
    select: { id: true },
  });

  const method = existing ? "PUT" : "POST";
  const url = existing ? `${apiBaseUrl}/v2/mission/${CLIENT_ID}` : `${apiBaseUrl}/v2/mission`;

  console.log(`${method === "POST" ? "➕" : "🔄"} ${method} ${url}`);

  if (isDryRun) {
    console.log(`   Payload (dry-run) :`);
    console.log(JSON.stringify(buildMissionPayload(), null, 2));
    return;
  }

  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", "x-api-key": publisher.apikey },
      body: JSON.stringify(buildMissionPayload()),
    });

    const body = (await response.json()) as { ok: boolean; data?: { statusCode?: string; statusComment?: string } };

    if (!response.ok || !body.ok) {
      console.error("   ❌ HTTP %d :", response.status, JSON.stringify(body));
      process.exit(1);
    }

    const statusCode = body.data?.statusCode ?? "?";
    const comment = body.data?.statusComment ? ` (${body.data.statusComment})` : "";
    console.log(`   ✅ ${statusCode}${comment}`);
  } catch (err) {
    console.error(`   ❌ Erreur réseau :`, err);
    process.exit(1);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
