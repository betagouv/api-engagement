// Règles de la navigation, sans dépendance à Strapi (vérifiables seules). Une URL est un chemin du site ou une adresse https :
// jamais `javascript:` ni `//hote` (lu comme une URL absolue par le navigateur).
const INTERNAL_PATH = /^\/(?!\/)\S*$/;
const EXTERNAL_URL = /^https:\/\/[^\s/]+\S*$/;

type Link = { label?: string; type?: string | null; url?: string | null; children?: Link[] | null };

const checkLink = (link: Link, where: string, canHaveChildren: boolean): string | null => {
  const children = link.children ?? [];
  if (children.length > 0) {
    if (!canHaveChildren) {
      return `${where} : un sous-menu ne peut pas avoir de sous-menu.`;
    }
    if (link.type || link.url) {
      return `${where} : une entrée qui déplie un sous-menu n'a pas de lien propre (laisser le type vide).`;
    }
    for (const [i, child] of children.entries()) {
      const error = checkLink(child, `${where} › sous-entrée ${i + 1}`, false);
      if (error) {
        return error;
      }
    }
    return null;
  }
  if (!link.type) {
    return `${where} : choisir un type de cible, ou ajouter des sous-entrées.`;
  }
  if (link.type === "url") {
    if (!link.url) {
      return `${where} : renseigner l'URL.`;
    }
    if (!INTERNAL_PATH.test(link.url) && !EXTERNAL_URL.test(link.url)) {
      return `${where} : l'URL doit commencer par / ou par https://.`;
    }
  }
  return null;
};

// Message du premier défaut, `null` si la navigation est valide.
export const validateNavigation = (items: Link[] | null | undefined): string | null => {
  for (const [i, item] of (items ?? []).entries()) {
    const error = checkLink(item, `Entrée ${i + 1}`, true);
    if (error) {
      return error;
    }
  }
  return null;
};
