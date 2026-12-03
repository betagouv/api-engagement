/**
 * Crée le publisher "Service national" s'il n'existe pas, et dépose ses images sur le bucket.
 * S'il existe déjà, seuls le logo et la clé API manquants sont complétés.
 *
 * À exécuter avant create-service-national-mission.ts. La base (DB) et le bucket visés sont ceux du .env.
 *
 * Usage :
 *   npx ts-node -r tsconfig-paths/register scripts/missions/service-national/create-service-national-publisher.ts [--dry-run]
 *
 * Note : les variables Scaleway (SCW_ACCESS_KEY, SCW_SECRET_KEY, SCW_HOST,
 * BUCKET_NAME, REGION) doivent être présentes dans .env sauf en mode --dry-run.
 */

import dotenv from "dotenv";

dotenv.config();

import { randomUUID } from "crypto";
import { readFileSync } from "fs";
import { join } from "path";

import { prisma } from "@/db/postgres";
import { publisherService } from "@/services/publisher";
import { PublisherMissionType } from "@/types/publisher";
import { PUBLISHER_ID } from "./publisher";

const PUBLISHER_NAME = "Service national";

const IMAGES = [
  { file: "logo.webp", contentType: "image/webp" },
  { file: "service-national.png", contentType: "image/png" },
];

async function run() {
  const isDryRun = process.argv.includes("--dry-run");
  console.log(`\n🎖️  Publisher ${PUBLISHER_NAME} (${PUBLISHER_ID})${isDryRun ? " [DRY RUN]" : ""}\n`);

  const existing = await prisma.publisher.findUnique({
    where: { id: PUBLISHER_ID },
    select: { name: true, apikey: true, logo: true, isAnnonceur: true, deletedAt: true },
  });

  if (existing?.deletedAt) {
    throw new Error(`Le publisher "${existing.name}" est supprimé : à restaurer manuellement`);
  }
  if (existing && !existing.isAnnonceur) {
    throw new Error(`Le publisher "${existing.name}" existe mais n'est pas un annonceur`);
  }
  if (!existing && (await publisherService.publisherExistsByName(PUBLISHER_NAME))) {
    throw new Error(`Un publisher "${PUBLISHER_NAME}" existe déjà avec un autre ID`);
  }

  console.log(existing ? `📋  Existe déjà : ${existing.name}` : "➕  À créer");
  if (isDryRun) {
    console.log(`   logo   : ${existing?.logo ?? "à renseigner"}`);
    console.log(`   apikey : ${existing?.apikey ? "présente" : "à créer"}`);
    console.log(`   images : ${IMAGES.map(({ file }) => file).join(", ")} à déposer`);
    return;
  }

  // Import dynamique : le module lève une erreur au chargement sans les variables Scaleway
  const s3 = await import("@/services/s3");
  const urls: string[] = [];
  for (const { file, contentType } of IMAGES) {
    const objectName = `publishers/${PUBLISHER_ID}/${file}`;
    await s3.putObject(objectName, readFileSync(join(__dirname, file)), { ACL: s3.OBJECT_ACL.PUBLIC_READ, ContentType: contentType });
    urls.push(`${s3.BUCKET_URL}/${objectName}`);
    console.log(`🖼️  ${urls[urls.length - 1]}`);
  }
  const [logo] = urls;

  if (!existing) {
    await publisherService.createPublisher({
      id: PUBLISHER_ID,
      name: PUBLISHER_NAME,
      url: "https://www.defense.gouv.fr/nous-rejoindre/service-national",
      logo,
      apikey: randomUUID(),
      missionType: PublisherMissionType.APPELE_SERVICE_NATIONAL,
      isAnnonceur: true,
      // Obligatoire pour un annonceur ; les candidatures se font sur le site du ministère
      expectedApplications: false,
    });
    console.log("✅  Publisher créé");
    return;
  }

  await prisma.publisher.update({
    where: { id: PUBLISHER_ID },
    data: { ...(existing.logo ? {} : { logo }), ...(existing.apikey ? {} : { apikey: randomUUID() }) },
  });
  console.log("✅  Publisher à jour");
}

run()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
