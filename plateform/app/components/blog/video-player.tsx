import { useEffect, useId, useRef, useState } from "react";

import { activeCueIndex, type Cue, formatTimestamp } from "~/utils/vtt";

type Props = {
  slug: string;
  src: string;
  poster?: string;
  durationSeconds: number;
  cues: Cue[];
  // Sous-titres incrustés dans l'image : pas de piste affichée en plus.
  burnedInSubtitles: boolean;
  // Poids du fichier TXT, en octets (affiché sur le lien de téléchargement).
  transcriptSize: number;
  // Vidéos voisines (modale) : boutons du panneau « Contrôles ».
  onPrevious?: () => void;
  onNext?: () => void;
};

const STEP_SECONDS = 2;

// Lecteur de vidéo verticale (9:16) : commandes accessibles au clavier (vrais boutons et curseur), transcript horodaté qui suit la lecture, pas de lecture automatique.
// Sans JavaScript (ou avant l'hydratation), la vidéo garde les commandes natives du navigateur.
export default function VideoPlayer({ slug, src, poster, durationSeconds, cues, burnedInSubtitles, transcriptSize, onPrevious, onNext }: Props) {
  const id = useId();
  const video = useRef<HTMLVideoElement>(null);
  const transcript = useRef<HTMLUListElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(durationSeconds);
  const [subtitles, setSubtitles] = useState(true);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [message, setMessage] = useState("");

  const hasSubtitleTrack = !burnedInSubtitles && cues.length > 0;
  const active = activeCueIndex(cues, time);

  useEffect(() => setReady(true), []);

  useEffect(() => {
    const track = video.current?.textTracks[0];
    if (track) track.mode = subtitles ? "showing" : "hidden";
  }, [subtitles, ready]);

  // La réplique en cours reste visible dans le panneau (défilement du panneau seul : la page ne bouge pas).
  useEffect(() => {
    const list = transcript.current;
    const current = list?.children[active] as HTMLElement | undefined;
    if (showTranscript && list && current) list.scrollTop = current.offsetTop - list.offsetTop - list.clientHeight / 2 + current.clientHeight / 2;
  }, [active, showTranscript]);

  // `time` est mis à jour tout de suite : sans cela, des flèches enchaînées sur le curseur repartiraient toutes de la valeur d'avant le premier saut.
  const seek = (seconds: number) => {
    const target = Math.min(Math.max(seconds, 0), duration);
    if (video.current) video.current.currentTime = target;
    setTime(target);
  };
  const toggle = () => (video.current?.paused ? video.current.play() : video.current?.pause());
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/actualites/${slug}`);
      setMessage("Lien copié");
    } catch {
      setMessage("Impossible de copier le lien");
    }
  };

  const iconButton = "fr-btn fr-btn--sm fr-btn--tertiary-no-outline";
  const transcriptId = `${id}-transcript`;
  const controlsId = `${id}-controls`;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="w-full max-w-sm">
        <div className="mb-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-file-text-line fr-btn--icon-left"
            aria-expanded={showTranscript}
            aria-controls={transcriptId}
            onClick={() => setShowTranscript(!showTranscript)}
          >
            Transcription
          </button>
          <button
            type="button"
            className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-accessibility-line fr-btn--icon-left"
            aria-expanded={showControls}
            aria-controls={controlsId}
            onClick={() => setShowControls(!showControls)}
          >
            Contrôles
          </button>
        </div>

        <div id={controlsId} hidden={!showControls} className="mb-4">
          <ul className="fr-btns-group fr-btns-group--inline fr-btns-group--sm">
            <li>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={toggle}>
                {playing ? "Pause" : "Lecture"}
              </button>
            </li>
            <li>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" aria-pressed={!muted} onClick={() => setMuted(!muted)}>
                {muted ? "Activer le son" : "Couper le son"}
              </button>
            </li>
            {onPrevious && (
              <li>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={onPrevious}>
                  Vidéo précédente
                </button>
              </li>
            )}
            {onNext && (
              <li>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={onNext}>
                  Vidéo suivante
                </button>
              </li>
            )}
            <li>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => seek((video.current?.currentTime ?? 0) - STEP_SECONDS)}>
                Retour -{STEP_SECONDS}s
              </button>
            </li>
            <li>
              <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" onClick={() => seek((video.current?.currentTime ?? 0) + STEP_SECONDS)}>
                Avancer +{STEP_SECONDS}s
              </button>
            </li>
            {hasSubtitleTrack && (
              <li>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--secondary" aria-pressed={subtitles} onClick={() => setSubtitles(!subtitles)}>
                  Sous-titres
                </button>
              </li>
            )}
          </ul>
        </div>

        {/* Sous-titres incrustés dans l'image, ou piste conditionnelle ci-dessous : la règle ne voit pas le `<track>` rendu sous condition. */}
        {/* eslint-disable-next-line jsx-a11y-x/media-has-caption */}
        <video
          ref={video}
          className="aspect-[9/16] max-h-[65vh] w-full rounded bg-black object-contain"
          src={src}
          poster={poster}
          preload="metadata"
          playsInline
          muted={muted}
          controls={!ready}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onLoadedMetadata={(event) => Number.isFinite(event.currentTarget.duration) && setDuration(event.currentTarget.duration)}
        >
          {hasSubtitleTrack && <track kind="subtitles" srcLang="fr" label="Français" src={`/actualites/${slug}/sous-titres.vtt`} default />}
        </video>

        {ready && (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              className={`${iconButton} ${playing ? "fr-icon-pause-circle-fill" : "fr-icon-play-circle-fill"}`}
              title={playing ? "Mettre en pause" : "Lire la vidéo"}
              onClick={toggle}
            >
              {playing ? "Mettre en pause" : "Lire la vidéo"}
            </button>
            <input
              type="range"
              className="min-w-0 flex-1 accent-action-high-blue-france"
              min={0}
              max={Math.max(Math.floor(duration), 1)}
              step={1}
              value={Math.floor(time)}
              aria-label="Progression de la vidéo"
              aria-valuetext={`${formatTimestamp(time)} sur ${formatTimestamp(duration)}`}
              onChange={(event) => seek(Number(event.target.value))}
            />
            <span className="fr-text--xs fr-mb-0 whitespace-nowrap" aria-hidden="true">
              {formatTimestamp(time)} / {formatTimestamp(duration)}
            </span>
            <button type="button" className={`${iconButton} fr-icon-links-line`} title="Copier le lien de la vidéo" onClick={copyLink}>
              Copier le lien de la vidéo
            </button>
            <button
              type="button"
              className={`${iconButton} ${muted ? "fr-icon-volume-mute-fill" : "fr-icon-volume-up-fill"}`}
              title={muted ? "Activer le son" : "Couper le son"}
              onClick={() => setMuted(!muted)}
            >
              {muted ? "Activer le son" : "Couper le son"}
            </button>
          </div>
        )}
        <p role="status" className="fr-text--xs fr-mb-0 fr-mt-1v">
          {message}
        </p>
      </div>

      {cues.length > 0 && (
        <section id={transcriptId} hidden={!showTranscript} aria-labelledby={`${transcriptId}-title`} className="w-full max-w-md bg-[var(--background-alt-grey)] p-6">
          <div className="flex items-start justify-between gap-4">
            <h2 id={`${transcriptId}-title`} className="fr-h4 fr-mb-2w">
              Transcription
            </h2>
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line fr-btn--icon-right" onClick={() => setShowTranscript(false)}>
              Fermer la transcription
            </button>
          </div>
          <ul ref={transcript} className="fr-raw-list m-0 max-h-[28rem] overflow-y-auto p-0">
            {cues.map((cue, i) => (
              <li key={cue.start + cue.text}>
                <button
                  type="button"
                  className={`block w-full border-l-4 px-3 py-2 text-left ${i === active ? "border-action-high-blue-france! bg-background-contrast-blue-france! font-bold text-action-high-blue-france!" : "border-transparent!"}`}
                  aria-current={i === active ? "true" : undefined}
                  onClick={() => seek(cue.start)}
                >
                  <span className="fr-text--xs fr-mb-0 block">{formatTimestamp(cue.start)}</span>
                  {cue.text}
                </button>
              </li>
            ))}
          </ul>
          <a className="fr-link fr-link--download fr-mt-2w" href={`/actualites/${slug}/transcription.txt`} download>
            Télécharger la transcription
            <span className="fr-link__detail">TXT – {Math.max(1, Math.round(transcriptSize / 1024))} Ko</span>
          </a>
        </section>
      )}
    </div>
  );
}
