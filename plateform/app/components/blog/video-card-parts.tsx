import type { MouseEvent } from "react";

import type { CmsArticleCard } from "~/services/cms.server";
import { formatTimestamp } from "~/utils/vtt";

// Éléments communs aux cartes qui peuvent porter une vidéo (liste et derniers articles, section d'actualité de l'accueil).
export const isVideo = (article: Pick<CmsArticleCard, "kind">): boolean => article.kind === "video";

// « Vidéo · 0:48 » (sans la durée si elle manque).
export const videoLabel = (article: Pick<CmsArticleCard, "video">): string =>
  article.video?.durationSeconds ? `Vidéo · ${formatTimestamp(article.video.durationSeconds)}` : "Vidéo";

// Icône de lecture centrée sur une vignette (décorative : le lien porte déjà le titre). Le parent doit être `relative`.
export function PlayOverlay() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      <span className="fr-icon-play-circle-fill fr-icon--lg text-white drop-shadow" />
    </span>
  );
}

// Clic simple sur le lien d'une vidéo : ouvre la modale. Sans JavaScript, ou avec une touche modificatrice (nouvel onglet), le lien mène à la page de la vidéo.
export const openVideoOnClick = (article: Pick<CmsArticleCard, "kind" | "slug">, onOpenVideo?: (slug: string) => void) => (event: MouseEvent<HTMLAnchorElement>) => {
  if (isVideo(article) && onOpenVideo && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    onOpenVideo(article.slug);
  }
};
