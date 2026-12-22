import { data } from "react-router";

import type { VideoModalData } from "~/components/blog/video-modal";
import { getCmsArticle, getCmsVideoCaptions, getCmsVideoNeighbours } from "~/services/cms.server";
import { parseVtt, transcriptBytes, transcriptText } from "~/utils/vtt";

import type { Route } from "./+types/blog-video-file";

// Fichiers d'une vidéo publiée : `/transcription.txt` (téléchargement), `/sous-titres.vtt` (piste de sous-titres du lecteur), tous deux tirés du .vtt,
// et `/video.json` (données du lecteur dans la modale). Le brouillon d'une preview n'y a pas accès.
export async function loader({ params, request }: Route.LoaderArgs) {
  const article = await getCmsArticle(params.slug);
  const video = article?.kind === "video" ? article.video : null;
  if (!article || !video?.file) throw data("Introuvable", { status: 404 });

  const source = video.captions?.url ? await getCmsVideoCaptions(video.captions.url) : null;
  const cache = { "Cache-Control": "public, max-age=60" };
  const { pathname } = new URL(request.url);

  if (pathname.endsWith(".json")) {
    const cues = source ? parseVtt(source) : [];
    const modal: VideoModalData = {
      slug: article.slug,
      title: article.title,
      chapeau: article.chapeau,
      src: video.file.url,
      poster: article.cover?.url,
      durationSeconds: video.durationSeconds ?? 0,
      burnedInSubtitles: video.burnedInSubtitles,
      cues,
      transcriptSize: cues.length > 0 ? transcriptBytes(article.title, cues) : 0,
      ...(await getCmsVideoNeighbours(article.slug)),
    };
    return Response.json(modal, { headers: cache });
  }

  if (!source) throw data("Introuvable", { status: 404 });
  if (pathname.endsWith(".vtt")) {
    return new Response(source, { headers: { "Content-Type": "text/vtt; charset=utf-8", ...cache } });
  }
  return new Response(transcriptText(article.title, parseVtt(source)), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${article.slug}-transcription.txt"`, ...cache },
  });
}
