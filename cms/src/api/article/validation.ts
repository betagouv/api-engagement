// Règles de publication d'un article, sans dépendance à Strapi (vérifiables seules, cf. `scripts/check-article-validation.ts`).
// Un brouillon reste libre : seuls les champs de la publication sont contrôlés.
type Media = { mime?: string | null; ext?: string | null } | null | undefined;

export type ArticleToPublish = {
  // `null` (articles antérieurs au champ) vaut « article ».
  kind?: string | null;
  blocks?: unknown[] | null;
  video?: { file?: Media; captions?: Media; durationSeconds?: number | null } | null;
};

// Message du premier défaut, `null` si l'article peut être publié.
export const validateArticle = ({ kind, blocks, video }: ArticleToPublish): string | null => {
  if (kind !== "video") {
    return (blocks ?? []).length === 0 ? "Article : ajouter au moins un bloc de contenu." : null;
  }
  if (!video?.file) {
    return "Vidéo : renseigner le composant « Vidéo » avec le fichier mp4.";
  }
  if (!video.file.mime?.startsWith("video/")) {
    return "Vidéo : le fichier doit être une vidéo (mp4).";
  }
  if (!video.captions) {
    return "Vidéo : ajouter le fichier de sous-titres et de transcript (.vtt).";
  }
  if (video.captions.ext?.toLowerCase() !== ".vtt") {
    return "Vidéo : le fichier de sous-titres doit être au format WebVTT (.vtt).";
  }
  if (!video.durationSeconds) {
    return "Vidéo : renseigner la durée en secondes.";
  }
  return null;
};
