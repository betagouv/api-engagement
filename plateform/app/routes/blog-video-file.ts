import { data } from "react-router";

import { getCmsArticle, getCmsVideoCaptions } from "~/services/cms.server";
import { parseVtt, transcriptText } from "~/utils/vtt";

import type { Route } from "./+types/blog-video-file";

// Fichiers d'une vidéo publiée, servis depuis son .vtt : `/transcription.txt` (téléchargement) et `/sous-titres.vtt` (piste de sous-titres du lecteur).
// Le brouillon d'une preview n'y a pas accès : la piste de sous-titres y est absente tant que la vidéo n'est pas publiée.
export async function loader({ params, request }: Route.LoaderArgs) {
  const article = await getCmsArticle(params.slug);
  const captionsUrl = article?.kind === "video" ? article.video?.captions?.url : undefined;
  const source = captionsUrl ? await getCmsVideoCaptions(captionsUrl) : null;
  if (!article || !source) throw data("Introuvable", { status: 404 });

  const cache = { "Cache-Control": "public, max-age=60" };
  if (new URL(request.url).pathname.endsWith(".vtt")) {
    return new Response(source, { headers: { "Content-Type": "text/vtt; charset=utf-8", ...cache } });
  }
  return new Response(transcriptText(article.title, parseVtt(source)), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${article.slug}-transcription.txt"`, ...cache },
  });
}
