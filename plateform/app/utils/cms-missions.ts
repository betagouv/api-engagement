import type { MissionBrowse, MissionBrowseFilters } from "@engagement/dto";

import type { CarouselSlotType } from "~/services/tracking/types";
import type { CmsMissionSlot } from "~/types/cms";

// Mission du carrousel, avec son origine (emplacement du CMS ou tirage au hasard) pour le tracking des clics.
export type CarouselMission = MissionBrowse & { slotType?: CarouselSlotType };

// Requêtes du carrousel du bloc « Missions » : une par mission mise en avant, puis (option) 10 missions de la page
// `randomPage`. La tranche d'âge du bloc s'applique à toutes.
export const buildCarouselFilters = (
  { slots, fillWithRandom, trancheAge }: { slots: CmsMissionSlot[]; fillWithRandom: boolean; trancheAge?: string | null },
  randomPage: number,
): MissionBrowseFilters[] => {
  const age = trancheAge ? { tranche_age: trancheAge } : {};
  return [
    ...slots.map(({ dispositif, domaineEngagement }) => ({
      ...(dispositif && { dispositif }),
      ...(domaineEngagement && { domaine_engagement: domaineEngagement }),
      ...age,
      pageSize: 1,
    })),
    ...(fillWithRandom ? [{ ...age, pageSize: 10, page: randomPage }] : []),
  ];
};

// Fusionne les résultats de `buildCarouselFilters` (emplacements d'abord, puis tirage au hasard) : une mission déjà présente
// garde sa première place et son origine.
export const mergeCarouselResults = (results: MissionBrowse[][], slotCount: number): CarouselMission[] => {
  const seen = new Set<string>();
  return results.flatMap((missions, queryIndex) =>
    missions.flatMap((mission) => {
      if (seen.has(mission.id)) return [];
      seen.add(mission.id);
      return [{ ...mission, slotType: queryIndex < slotCount ? ("fixed" as const) : ("random" as const) }];
    }),
  );
};

export type CmsCustomButton = { label?: string | null; url?: string | null };

// Bouton défini sur le bloc s'il a un libellé et un lien, sinon le bouton par défaut de la page.
export const resolveCmsButton = (custom: CmsCustomButton | undefined, fallback: { to: string; label: string }): { to: string; label: string } =>
  custom?.label && custom.url ? { to: custom.url, label: custom.label } : fallback;
