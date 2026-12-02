import { useState } from "react";

// « Partager l'article » : feuille de partage du système quand elle existe, sinon copie du lien. Le résultat est annoncé (RGAA 7.5).
export default function ShareButton({ title }: { title: string }) {
  const [message, setMessage] = useState("");

  const share = async () => {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage("Lien copié dans le presse-papiers");
    } catch (error) {
      // Annulation du partage par l'utilisateur : rien à signaler.
      if (!(error instanceof DOMException && error.name === "AbortError")) setMessage("Impossible de partager : copiez l'adresse de la page");
    }
  };

  return (
    <div>
      <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm fr-icon-share-line fr-btn--icon-left" onClick={share}>
        Partager l'article
      </button>
      <p role="status" className="fr-text--xs fr-mb-0 fr-mt-1v">
        {message}
      </p>
    </div>
  );
}
