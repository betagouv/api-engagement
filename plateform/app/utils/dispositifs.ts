export const dispositifPath = (slug: string): string => `/dispositifs/${slug}`;

// Pastilles de la carte : une par ligne dans le CMS.
export const dispositifTags = (cardTags: string | null): string[] =>
  (cardTags ?? "")
    .split("\n")
    .map((tag) => tag.trim())
    .filter(Boolean);
