import { describe, expect, it } from "vitest";

import { organizationService } from "@/services/organization";

describe("organizationService bulk RNA import", () => {
  it("writes only new or changed organizations and preserves omitted fields", async () => {
    const syncAt = new Date("2026-10-01T00:00:00Z");
    const updatedAt = new Date("2026-09-10T12:15:00Z");
    const unchanged = { rna: "W999999991", title: "L'association", updatedAt, syncAt, sirets: ["12345678901234"] };
    const changed = { rna: "W999999992", title: "Association", updatedAt, syncAt, website: "https://example.org" };
    expect(await organizationService.bulkUpsertByRna([unchanged, { ...changed, names: ["Nom de modération"] }])).toBe(2);

    const nextSyncAt = new Date("2026-11-01T00:00:00Z");
    const newOrganization = { rna: "W999999993", title: "Nouvelle association", syncAt: nextSyncAt };
    const nextBatch = [{ ...unchanged, syncAt: nextSyncAt }, { ...changed, title: "Association modifiée", website: null, syncAt: nextSyncAt }, newOrganization];
    expect(await organizationService.bulkUpsertByRna(nextBatch)).toBe(2);
    expect(await organizationService.bulkUpsertByRna(nextBatch)).toBe(0);

    expect(await organizationService.findOneOrganizationByRna(unchanged.rna)).toMatchObject({ syncAt, updatedAt, sirets: unchanged.sirets });
    expect(await organizationService.findOneOrganizationByRna(changed.rna)).toMatchObject({
      title: "Association modifiée",
      website: null,
      syncAt: nextSyncAt,
      updatedAt,
      names: ["nom-de-moderation"],
    });
    expect(await organizationService.findOneOrganizationByRna(newOrganization.rna)).toMatchObject({ title: newOrganization.title, syncAt: nextSyncAt });
  });
});
