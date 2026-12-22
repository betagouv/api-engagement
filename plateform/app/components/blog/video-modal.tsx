import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";

import type { CmsVideoLink } from "~/services/cms.server";
import { articlePath } from "~/utils/blog";
import type { Cue } from "~/utils/vtt";
import VideoPlayer from "./video-player";

// Données du lecteur d'une vidéo (`/actualites/<slug>/video.json`).
export type VideoModalData = {
  slug: string;
  title: string;
  chapeau: string;
  src: string;
  poster?: string;
  durationSeconds: number;
  burnedInSubtitles: boolean;
  cues: Cue[];
  transcriptSize: number;
  previous: CmsVideoLink | null;
  next: CmsVideoLink | null;
};

type Props = {
  // Vidéo ouverte (`?video=`), `null` : modale fermée.
  slug: string | null;
  // Fermeture par Échap, le bouton ou le fond.
  onClose: () => void;
  // Passage à la vidéo précédente ou suivante.
  onOpen: (slug: string) => void;
};

// Modale d'une vidéo : `<dialog>` natif (piège à focus, Échap, arrière-plan inerte et retour du focus sur la carte à la fermeture).
// La page complète `/actualites/<slug>` reste le lien direct (et celui que copie le lecteur).
export default function VideoModal({ slug, onClose, onOpen }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [data, setData] = useState<VideoModalData | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (slug && !element.open) element.showModal();
    if (!slug && element.open) element.close();
  }, [slug]);

  // Pas de défilement de la page derrière la modale.
  useEffect(() => {
    if (!slug) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [slug]);

  useEffect(() => {
    setData(null);
    setFailed(false);
    setExpanded(false);
    if (!slug) return;
    const controller = new AbortController();
    fetch(`${articlePath(slug)}/video.json`, { signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<VideoModalData>) : Promise.reject(new Error(String(response.status)))))
      .then(setData)
      .catch((error) => error.name !== "AbortError" && setFailed(true));
    return () => controller.abort();
  }, [slug]);

  // Le titre prend le focus à l'arrivée de la vidéo (et à chaque changement de vidéo) : il est annoncé, et le focus ne reste pas sur un bouton disparu.
  useEffect(() => {
    if (data) title.current?.focus({ preventScroll: true });
  }, [data]);

  return (
    // Le clic sur le fond n'est qu'un raccourci à la souris : le clavier ferme par Échap ou par le bouton « Fermer ».
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions
    <dialog
      ref={dialog}
      className="m-auto max-h-[95vh] w-fit max-w-[95vw] overflow-y-auto bg-background p-0 backdrop:bg-black/60"
      aria-labelledby={data ? titleId : undefined}
      aria-label={data ? undefined : "Vidéo"}
      // Échap : l'événement `close` suit la fermeture native, la page retire alors `?video=`.
      onClose={() => slug && onClose()}
      // Un clic sur le fond (le `<dialog>` lui-même, son contenu étant dans le `<div>`) ferme la modale.
      onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
    >
      {slug && (
        <div className="relative p-6">
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-right absolute top-3 right-3"
            onClick={() => dialog.current?.close()}
          >
            Fermer
          </button>

          {failed && (
            <div className="pt-12">
              <p>Cette vidéo n'est pas disponible dans la fenêtre.</p>
              <Link className="fr-link" to={articlePath(slug)}>
                Ouvrir la page de la vidéo
              </Link>
            </div>
          )}
          {!failed && !data && (
            <p className="fr-mb-0 pt-12" role="status">
              Chargement de la vidéo…
            </p>
          )}

          {data && (
            // Le bouton « Fermer » est posé en haut à droite : la rangée « Transcription / Contrôles » du lecteur lui laisse la place.
            <div className="pt-12">
              <VideoPlayer
                key={data.slug}
                slug={data.slug}
                src={data.src}
                poster={data.poster}
                durationSeconds={data.durationSeconds}
                cues={data.cues}
                burnedInSubtitles={data.burnedInSubtitles}
                transcriptSize={data.transcriptSize}
                onPrevious={data.previous ? () => onOpen(data.previous!.slug) : undefined}
                onNext={data.next ? () => onOpen(data.next!.slug) : undefined}
              />
              <h2 id={titleId} ref={title} tabIndex={-1} className="fr-h6 fr-mt-3w fr-mb-1w max-w-sm outline-none">
                {data.title}
              </h2>
              <p className={`fr-text--sm fr-mb-1w max-w-sm ${expanded ? "" : "line-clamp-2"}`}>{data.chapeau}</p>
              <button type="button" className="fr-link fr-link--sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? "Moins de détails" : "Détails"}
              </button>
              <p className="fr-text--sm fr-mb-0 fr-mt-2w">
                <Link className="fr-link fr-link--sm" to={articlePath(data.slug)}>
                  Ouvrir la page de la vidéo
                </Link>
              </p>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}
