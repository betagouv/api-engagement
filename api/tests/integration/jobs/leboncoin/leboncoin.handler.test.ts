import { beforeEach, describe, expect, it, vi } from "vitest";

// Force la branche "production" du handler (stockage S3 + Import) plutôt que
// l'écriture des fichiers locaux du mode développement. Le reste de @/config
// (PUBLISHER_IDS, etc.) est conservé tel quel.
vi.mock("@/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/config")>();
  return { ...actual, ENV: "test" };
});

import { PUBLISHER_IDS } from "@/config";
import { prisma } from "@/db/postgres";
import { LeboncoinHandler } from "@/jobs/leboncoin/handler";
import { missionDiffusionService } from "@/services/mission-diffusion";
import publisherDiffusionRuleService from "@/services/publisher-diffusion-rule";
import { BUCKET_URL, putObject } from "@/services/s3";
import { PublisherMissionType } from "@/types/publisher";
import { createTestMission, createTestPublisher } from "../../../fixtures";

/**
 * Leboncoin job integration tests
 *
 * Leboncoin est un *diffuseur* : un flux XML par dispositif (Service Civique, SPV,
 * JeVeuxAider), chacun ciblant un publisher. Le périmètre de chaque flux vient du
 * snapshot `mission_diffusion` de LEBONCOIN (paramètre `diffuseurPublisherId` de
 * `buildWhere`), matérialisé après configuration des règles. Chaque flux est isolé :
 * une erreur sur l'un n'empêche pas les autres, et trace son propre Import.
 *
 * - putObject (S3) est mocké globalement (tests/vitest/shared.ts).
 */

const LEBONCOIN_ID = PUBLISHER_IDS.LEBONCOIN;
const JVA_ID = PUBLISHER_IDS.JEVEUXAIDER;
const SC_ID = PUBLISHER_IDS.SERVICE_CIVIQUE;

const SC_SLUG = "leboncoin-service-civique";
const SPV_SLUG = "leboncoin-spv";
const JVA_SLUG = "leboncoin-jeveuxaider";

// Adresse complète (code postal + ville) : requise pour que la mission soit localisable.
const LYON = [{ city: "Lyon", postalCode: "69001", departmentCode: "69", country: "France" } as any];
// departmentCode "13" → chef-lieu Marseille (13001), département Bouches-du-Rhône (SPV).
const BDR = [{ city: "Aix-en-Provence", postalCode: "13100", departmentCode: "13", country: "France" } as any];

const handler = new LeboncoinHandler();

/** Récupère le contenu XML stocké pour la clé "non datée" d'un flux. */
function getStoredXmlForSlug(slug: string): string | undefined {
  const call = vi.mocked(putObject).mock.calls.find(([key]) => key === `xml/${slug}.xml`);
  return call?.[1] as string | undefined;
}

/** Extrait le contenu CDATA de <description> de l'offre d'une mission dans un flux. */
function getDescription(xml: string | undefined, missionId: string): string {
  const offer = xml?.split("<job>").find((chunk) => chunk.includes(missionId)) ?? "";
  const match = offer.match(/<description>\s*<!\[CDATA\[([\s\S]*?)\]\]>/);
  if (!match) {
    throw new Error(`description introuvable pour ${missionId}`);
  }
  return match[1];
}

/** Crée un publisher SPV (missionType volontariat_sapeurs_pompiers) diffusé à leboncoin. */
async function createSpvPublisher() {
  const publisher = await createTestPublisher({ name: "SDIS", missionType: PublisherMissionType.VOLONTARIAT_SAPEURS_POMPIERS });
  await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, publisher.id);
  return publisher;
}

beforeEach(async () => {
  // mockReset (et pas seulement mockClear) : le test d'isolation remplace l'implémentation.
  vi.mocked(putObject)
    .mockReset()
    .mockResolvedValue({} as any);
  await prisma.import.deleteMany({});
  await createTestPublisher({ id: LEBONCOIN_ID, name: "Leboncoin" });
  await createTestPublisher({ id: JVA_ID, name: "JeVeuxAider" });
  await createTestPublisher({ id: SC_ID, name: "Service Civique" });
});

describe("LeboncoinHandler (integration test)", () => {
  it("route chaque mission vers le flux de son dispositif et trace un Import par flux", async () => {
    const spvPublisher = await createSpvPublisher();
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, JVA_ID);
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, SC_ID);

    const scMission = await createTestMission({ publisherId: SC_ID, statusCode: "ACCEPTED", title: "Aider les aînés", addresses: LYON });
    const jvaMission = await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", title: "Maintenir un lien", addresses: LYON });
    const spvMission = await createTestMission({ publisherId: spvPublisher.id, statusCode: "ACCEPTED", title: "Pompier volontaire", addresses: BDR });

    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);

    const result = await handler.handle();
    expect(result.success).toBe(true);

    const scXml = getStoredXmlForSlug(SC_SLUG);
    const spvXml = getStoredXmlForSlug(SPV_SLUG);
    const jvaXml = getStoredXmlForSlug(JVA_SLUG);

    // Service Civique : titre préfixé, mission présente uniquement dans son flux.
    expect(scXml).toContain(scMission.id);
    expect(scXml).toContain("Service Civique - Aider les aînés");
    expect(scXml).not.toContain(jvaMission.id);
    expect(scXml).not.toContain(spvMission.id);

    // JeVeuxAider : 1 offre/mission.
    expect(jvaXml).toContain(jvaMission.id);
    expect(jvaXml).not.toContain(scMission.id);

    // SPV : localisée au chef-lieu du département, titre départemental.
    expect(spvXml).toContain(spvMission.id);
    expect(spvXml).toContain("Volontariat Sapeur-Pompier - Bouches-du-Rhône");
    expect(spvXml).toContain("Marseille");
    expect(spvXml).toContain("13001");

    // Un Import SUCCESS par flux.
    const imports = await prisma.import.findMany({ where: { publisherId: LEBONCOIN_ID } });
    expect(imports).toHaveLength(3);
    expect(imports.every((imp) => imp.status === "SUCCESS")).toBe(true);
    expect(imports.map((imp) => imp.name).sort()).toEqual(["LEBONCOIN_JEVEUXAIDER", "LEBONCOIN_SERVICE_CIVIQUE", "LEBONCOIN_SPV"]);
  });

  it("n'inclut que les missions matérialisées dans le snapshot (exclusion d'organisation)", async () => {
    await publisherDiffusionRuleService.createScopedRule({
      diffuseurPublisherId: LEBONCOIN_ID,
      annonceurPublisherId: JVA_ID,
      field: "publisherOrganization.clientId",
      fieldType: "string",
      operator: "is_not",
      value: "excluded-org",
    });

    const kept = await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", organizationClientId: "kept-org", addresses: LYON });
    const excluded = await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", organizationClientId: "excluded-org", addresses: LYON });

    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);

    const result = await handler.handle();
    expect(result.success).toBe(true);

    const jvaXml = getStoredXmlForSlug(JVA_SLUG);
    expect(jvaXml).toContain(kept.id);
    expect(jvaXml).not.toContain(excluded.id);
  });

  it("exclut du flux Service Civique une mission sans code postal (filtre au niveau requête)", async () => {
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, SC_ID);

    const located = await createTestMission({ publisherId: SC_ID, statusCode: "ACCEPTED", addresses: LYON });
    const noPostalCode = await createTestMission({
      publisherId: SC_ID,
      statusCode: "ACCEPTED",
      remote: "no",
      addresses: [{ city: "Nulle-part", postalCode: null, departmentCode: null } as any],
    });

    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);

    const result = await handler.handle();
    expect(result.success).toBe(true);

    const scXml = getStoredXmlForSlug(SC_SLUG);
    expect(scXml).toContain(located.id);
    expect(scXml).not.toContain(noPostalCode.id);
  });

  it("ne décompte pas les missions Service Civique écartées du quota de 1000 offres", async () => {
    const rejected = await createTestMission({
      publisherId: SC_ID,
      statusCode: "ACCEPTED",
      remote: "no",
      addresses: [{ city: "Mamoudzou", postalCode: "97600" }],
    });
    const missions = Array.from({ length: 1001 }, (_, index) => ({
      id: `sc-quota-${index}`,
      clientId: `sc-quota-${index}`,
      title: "Mission Service Civique",
      publisherId: SC_ID,
      statusCode: "ACCEPTED" as const,
      remote: "full" as const,
      createdAt: new Date(Date.UTC(2020, 0, 1, 0, index)),
    }));
    await prisma.mission.createMany({ data: missions });
    await prisma.missionDiffusion.createMany({
      data: [rejected, ...missions].map(({ id }) => ({ missionId: id, distributionPublisherId: LEBONCOIN_ID })),
    });

    const result = await handler.handle();

    expect(result.serviceCivique?.sent).toBe(1000);
    const xml = getStoredXmlForSlug(SC_SLUG);
    expect(xml).not.toContain(rejected.id);
    expect(xml).not.toContain(`<![CDATA[${missions[0].id}]]>`);
    expect(xml).toContain(`<![CDATA[${missions[1].id}]]>`);
  });

  it("isole un flux en échec : les autres flux aboutissent quand même", async () => {
    const spvPublisher = await createSpvPublisher();
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, JVA_ID);
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, SC_ID);

    await createTestMission({ publisherId: SC_ID, statusCode: "ACCEPTED", addresses: LYON });
    await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", addresses: LYON });
    await createTestMission({ publisherId: spvPublisher.id, statusCode: "ACCEPTED", addresses: BDR });

    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);

    // Le stockage du seul flux SPV échoue.
    vi.mocked(putObject).mockImplementation((key: string) => (key.includes(SPV_SLUG) ? Promise.reject(new Error("boom")) : (Promise.resolve({}) as any)));

    const result = await handler.handle();

    // Le run global est en échec, mais SC et JVA ont abouti.
    expect(result.success).toBe(false);
    expect(result.spv?.ok).toBe(false);
    expect(result.serviceCivique?.ok).toBe(true);
    expect(result.jva?.ok).toBe(true);

    const imports = await prisma.import.findMany({ where: { publisherId: LEBONCOIN_ID } });
    const byName = Object.fromEntries(imports.map((imp) => [imp.name, imp.status]));
    expect(byName["LEBONCOIN_SPV"]).toBe("FAILED");
    expect(byName["LEBONCOIN_SERVICE_CIVIQUE"]).toBe("SUCCESS");
    expect(byName["LEBONCOIN_JEVEUXAIDER"]).toBe("SUCCESS");
  });
});

describe("LeboncoinHandler — formatage des descriptions", () => {
  async function runJva(overrides: Record<string, any>) {
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, JVA_ID);
    const mission = await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", addresses: LYON, ...overrides });
    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);
    await handler.handle();
    return getDescription(getStoredXmlForSlug(JVA_SLUG), mission.id);
  }

  it("HTML : blocs séparés par une ligne vide, puces sur des lignes distinctes, casse conservée, sans balise", async () => {
    const description = await runJva({ descriptionHtml: "<h2>Et si vous veniez ?</h2><p>Premier paragraphe.</p><ul><li>Un</li><li>Deux</li></ul>" });
    expect(description).not.toContain("<");
    expect(description).toContain("Et si vous veniez ?\n\nPremier paragraphe.");
    expect(description).toMatch(/\* Un\n\s*\* Deux/);
  });

  it("texte brut multi-lignes (POST v2/mission sans balise) : \\n conservés", async () => {
    const text = "Ligne 1\nLigne 2\n\nParagraphe 2";
    expect(await runJva({ description: text, descriptionHtml: text })).toBe(text);
  });

  it("import XML : HTML avec <br> converti en \\n", async () => {
    expect(await runJva({ description: "Ligne 1 Ligne 2", descriptionHtml: "Ligne 1<br>Ligne 2" })).toBe("Ligne 1\nLigne 2");
  });

  it("descriptionHtml vide : repli sur description multi-lignes", async () => {
    expect(await runJva({ description: "A\nB", descriptionHtml: "" })).toBe("A\nB");
  });

  it("SPV : description aplatie + descriptionHtml HTML → \\n dans le flux", async () => {
    const spvPublisher = await createSpvPublisher();
    const mission = await createTestMission({
      publisherId: spvPublisher.id,
      statusCode: "ACCEPTED",
      addresses: BDR,
      description: "Titre Paragraphe",
      descriptionHtml: "<h3>Titre</h3><p>Paragraphe</p>",
    });
    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);
    await handler.handle();
    expect(getDescription(getStoredXmlForSlug(SPV_SLUG), mission.id)).toBe("Titre\n\nParagraphe");
  });

  it("Service Civique : intro, description puis conditions d'éligibilité séparées par une ligne vide", async () => {
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, SC_ID);
    const mission = await createTestMission({ publisherId: SC_ID, statusCode: "ACCEPTED", addresses: LYON, description: "Ma mission\nsur 2 lignes", organizationName: "Asso Test" });
    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);
    await handler.handle();
    const description = getDescription(getStoredXmlForSlug(SC_SLUG), mission.id);
    expect(description).toMatch(/^Mission de service civique proposée par Asso Test\.\n\nMa mission\nsur 2 lignes\n\nConditions d'éligibilité[\s\S]*se découvrir\.$/);
  });

  it("flux à URL stable : aucun objet horodaté", async () => {
    await publisherDiffusionRuleService.findOrCreateScopeRoot(LEBONCOIN_ID, JVA_ID);
    await createTestMission({ publisherId: JVA_ID, statusCode: "ACCEPTED", addresses: LYON });
    await missionDiffusionService.rebuildForDistributionPublisher(LEBONCOIN_ID);

    const result = await handler.handle();

    expect(
      vi
        .mocked(putObject)
        .mock.calls.map(([key]) => key)
        .sort()
    ).toEqual([`xml/${SC_SLUG}.xml`, `xml/${SPV_SLUG}.xml`, `xml/${JVA_SLUG}.xml`].sort());
    expect(result.jva?.url).toBe(`${BUCKET_URL}/xml/${JVA_SLUG}.xml`);
  });
});
