import type { MissionBrowseFilters, MissionDetailResponse } from "@engagement/dto";

import type { CmsBrowserResults } from "~/components/cms";
import { browseMissions, getMissionDetail } from "~/services/api/missions";
import type { CmsBlock } from "~/types/cms";
import { buildCarouselFilters, type CarouselMission, mergeCarouselResults } from "~/utils/cms-missions";
import { buildLandingBrowseFilters, getLandingMissionsConfig, getListOrder } from "~/utils/landing-missions";

// Données des blocs « missions » d'un contenu du CMS (page ou article), chargées côté serveur et rangées par index de bloc.
export async function loadCmsBlocksData(blocks: CmsBlock[], request: Request) {
  const browse = async (filters: MissionBrowseFilters) => {
    try {
      return (await browseMissions(filters, request)).data;
    } catch {
      return [];
    }
  };

  // Missions de chaque bloc « Missions » : les créneaux mis en avant, puis (option) 10 missions d'une page tirée
  // au hasard parmi les 10 premières pour varier le carrousel. Dédoublonnage par id.
  const missionsByBlock: Record<number, CarouselMission[]> = {};
  // Mission de chaque bloc « Fiche mission » : absente (introuvable, non diffusée, API indisponible) → bloc ignoré.
  const missionDetailsByBlock: Record<number, MissionDetailResponse> = {};
  // Page de résultats du bloc « Liste de missions filtrable » : filtres et page lus dans l'URL.
  const browsersByBlock: Record<number, CmsBrowserResults> = {};
  await Promise.all(
    blocks.map(async (block: CmsBlock, index: number) => {
      if (block.__component === "blocks.missions-browser") {
        const filters = buildLandingBrowseFilters(new URL(request.url).searchParams, getLandingMissionsConfig(block));
        const browsePage = filters.page ?? 1;
        const order = getListOrder(filters);
        try {
          const res = await browseMissions(filters, request);
          browsersByBlock[index] = { missions: res.data, total: res.total, page: browsePage, order };
        } catch {
          browsersByBlock[index] = { missions: [], total: 0, page: browsePage, order };
        }
        return;
      }
      if (block.__component === "blocks.mission-detail") {
        try {
          missionDetailsByBlock[index] = await getMissionDetail(block.missionId, request);
        } catch {
          // Bloc ignoré.
        }
        return;
      }
      if (block.__component !== "blocks.missions") return;
      const results = await Promise.all(buildCarouselFilters(block, Math.ceil(Math.random() * 10)).map(browse));
      missionsByBlock[index] = mergeCarouselResults(results, block.slots.length);
    }),
  );

  return { missionsByBlock, missionDetailsByBlock, browsersByBlock };
}
