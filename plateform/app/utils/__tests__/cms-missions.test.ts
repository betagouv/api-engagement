import { TAXONOMY } from "@engagement/taxonomy";
import { describe, expect, it } from "vitest";

import { getBlockSchema } from "~/services/cms-components.server";
import type { MissionBrowse } from "@engagement/dto";

import { buildCarouselFilters, mergeCarouselResults, resolveCmsButton } from "~/utils/cms-missions";

const slots = [
  { dispositif: "benevolat", domaineEngagement: "sport" },
  { dispositif: "reserve_gendarmerie", domaineEngagement: null },
];

describe("buildCarouselFilters", () => {
  it("applique la tranche d'âge aux missions mises en avant et au complément aléatoire", () => {
    expect(buildCarouselFilters({ slots, fillWithRandom: true, trancheAge: "moins_18_ans" }, 3)).toEqual([
      { dispositif: "benevolat", domaine_engagement: "sport", tranche_age: "moins_18_ans", pageSize: 1 },
      { dispositif: "reserve_gendarmerie", tranche_age: "moins_18_ans", pageSize: 1 },
      { tranche_age: "moins_18_ans", pageSize: 10, page: 3 },
    ]);
  });

  it("ne filtre pas sur l'âge sans tranche choisie, et n'ajoute pas de complément s'il est désactivé", () => {
    expect(buildCarouselFilters({ slots: [slots[1]], fillWithRandom: false, trancheAge: null }, 1)).toEqual([{ dispositif: "reserve_gendarmerie", pageSize: 1 }]);
  });
});

describe("resolveCmsButton", () => {
  const fallback = { to: "/quiz/age", label: "Trouver ma mission" };

  it("prend le bouton du bloc quand le libellé et le lien sont renseignés", () => {
    expect(resolveCmsButton({ label: "Voir toutes les missions", url: "/missions" }, fallback)).toEqual({ to: "/missions", label: "Voir toutes les missions" });
  });

  it("garde le bouton par défaut s'il manque l'un des deux", () => {
    expect(resolveCmsButton({ label: "Voir", url: null }, fallback)).toEqual(fallback);
    expect(resolveCmsButton({ label: "", url: "/missions" }, fallback)).toEqual(fallback);
    expect(resolveCmsButton(undefined, fallback)).toEqual(fallback);
  });
});

describe("bloc Missions", () => {
  it("ne propose que les tranches d'âge visibles de la taxonomie", () => {
    const keys = Object.entries(TAXONOMY.tranche_age.values)
      .filter(([, value]) => !("hidden" in value))
      .map(([key]) => key);
    expect(getBlockSchema("blocks.missions")?.fields.find(({ name }) => name === "trancheAge")?.options).toEqual(keys);
  });
});

describe("mergeCarouselResults", () => {
  const mission = (id: string) => ({ id }) as MissionBrowse;

  it("marque les missions des emplacements comme fixes et celles du tirage comme aléatoires", () => {
    const merged = mergeCarouselResults([[mission("a")], [mission("b")], [mission("c"), mission("d")]], 2);
    expect(merged.map(({ id, slotType }) => [id, slotType])).toEqual([
      ["a", "fixed"],
      ["b", "fixed"],
      ["c", "random"],
      ["d", "random"],
    ]);
  });

  it("garde la première place et l'origine fixe d'une mission aussi tirée au hasard", () => {
    const merged = mergeCarouselResults([[mission("a")], [mission("b"), mission("a")]], 1);
    expect(merged.map(({ id, slotType }) => [id, slotType])).toEqual([
      ["a", "fixed"],
      ["b", "random"],
    ]);
  });
});
