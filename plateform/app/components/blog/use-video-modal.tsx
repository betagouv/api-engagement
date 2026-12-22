import { useCallback, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";

import VideoModal from "./video-modal";

// Modale des vidéos pilotée par `?video=<slug>` : le bouton Précédent du navigateur la ferme, et l'adresse avec le paramètre rouvre la même vidéo.
// `open` à brancher sur les cartes (`ArticleCard`), `modal` à rendre une fois dans la page.
export function useVideoModal() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const slug = params.get("video");
  // Ouverte depuis une carte (entrée d'historique ajoutée) : on la ferme en revenant en arrière, sans doublon d'entrée. Ouverte par l'adresse : on retire le paramètre.
  const pushed = useRef(false);

  const change = useCallback(
    (next: string | null, replace: boolean) =>
      setParams(
        (previous) => {
          const copy = new URLSearchParams(previous);
          if (next) copy.set("video", next);
          else copy.delete("video");
          return copy;
        },
        { replace, preventScrollReset: true },
      ),
    [setParams],
  );

  const close = () => {
    if (!slug) return;
    if (pushed.current) {
      pushed.current = false;
      navigate(-1);
    } else {
      change(null, true);
    }
  };

  return {
    open: (next: string) => {
      pushed.current = true;
      change(next, false);
    },
    // Vidéo précédente ou suivante : remplace l'entrée d'historique, un seul retour ferme la modale.
    modal: <VideoModal slug={slug} onClose={close} onOpen={(next) => change(next, true)} />,
  };
}
