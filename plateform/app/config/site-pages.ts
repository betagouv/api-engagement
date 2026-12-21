import { QUIZ_FLOW } from "~/config/quiz-flow";

type StaticPage = {
  path: string;
  title: string;
  // Sitemap : `false` = absente (page noindex, ou déjà fournie par le CMS) ; une chaîne = adresse à déclarer à la place de `path`.
  sitemap?: false | string;
  // lastmod : uniquement une vraie date connue, jamais une date bidon commune à toutes les pages.
  lastmod?: string;
};

// Pages fixes, source commune du plan du site et du sitemap : toute nouvelle route de page s'ajoute ici (un test le vérifie).
// L'ordre est celui du plan du site.
export const STATIC_PAGES: StaticPage[] = [
  { path: "/", title: "Accueil" },
  // Le sitemap liste le premier step du flow actif (pas /quiz, simple redirection), qui suit le flow s'il change.
  { path: "/quiz", title: "Faire le quiz", sitemap: QUIZ_FLOW[0].route, lastmod: "2026-11-26" },
  { path: "/missions", title: "Toutes les missions", sitemap: false },
  // Listes du CMS : leur présence dans le sitemap dépend des contenus publiés.
  { path: "/actualites", title: "Actualités", sitemap: false },
  { path: "/dispositifs", title: "Dispositifs", sitemap: false },
  { path: "/statistiques", title: "Statistiques" },
  { path: "/plan-du-site", title: "Plan du site", sitemap: false },
  { path: "/accessibilite", title: "Accessibilité", sitemap: false },
  { path: "/mentions-legales", title: "Mentions légales", sitemap: false },
  { path: "/politique-de-confidentialite", title: "Politique de confidentialité", sitemap: false },
];
