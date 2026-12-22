import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/_index.tsx"),

  // SEO : robots.txt + sitemap.xml (généré à partir des pages publiques, cf. routes/sitemap.xml.ts).
  route("robots.txt", "routes/robots.txt.ts"),
  route("sitemap.xml", "routes/sitemap.xml.ts"),

  // Facade publique SSR : ces routes signent les appels backend avec PUBLISHER_API_KEY sans exposer la cle au navigateur.
  route("api/missions/browse", "routes/api.missions.browse.ts"),
  route("api/missions/browse/:id", "routes/api.missions.browse.$id.ts"),
  route("api/missions/match", "routes/api.missions.match.ts"),
  route("api/user-scoring", "routes/api.user-scoring.ts"),
  route("api/user-scoring/:id", "routes/api.user-scoring.$id.ts"),
  route("api/email/mission", "routes/api.email.mission.ts"),
  route("api/newsletter", "routes/api.newsletter.ts"),

  // Quiz — flow conditionnel, un step = une route, layout partagé.
  // Les steps de toutes les versions du parcours restent enregistrés (cf. config/quiz-flow) ;
  // seule la version active (QUIZ_FLOW_VERSION) pilote la navigation.
  route("quiz", "routes/quiz/_layout.tsx", [
    index("routes/quiz/_index.tsx"),
    // Steps des parcours q3 et q4.
    route("age", "routes/quiz/age.tsx"),
    route("handicap", "routes/quiz/handicap.tsx"),
    route("localisation", "routes/quiz/localisation.tsx"),
    route("mobilite", "routes/quiz/mobilite.tsx"),
    route("motivation-recherche", "routes/quiz/motivation-recherche.tsx"),
    route("rythme", "routes/quiz/rythme.tsx"),
    route("domaine-engagement", "routes/quiz/domaine-engagement.tsx"),
    route("activite", "routes/quiz/activite.tsx"),
    route("equipe", "routes/quiz/equipe.tsx"),
    route("autonomie", "routes/quiz/autonomie.tsx"),
    // Page email avant les résultats : dernier step de q4, aussi atteinte via le raccourci « Voir toutes les missions ».
    route("email", "routes/quiz/email.tsx"),
  ]),

  // Landings marketing, isolées dans `routes/landings` (composants dans `components/landings`) :
  // souvent éphémères, elles restent identifiables et supprimables d'un bloc.

  // « J'accompagne des jeunes » : entrée dédiée aux accompagnateurs (conseillers, informateurs jeunesse, animateurs), inscription à l'avant-première de l'espace pro.
  route("accompagnateurs", "routes/landings/accompagnateurs.tsx"),

  // Outils internes affichés dans l'admin Strapi (iframe) : pas de header/footer (cf. root.tsx), non indexés.
  // Composants du CMS (exemples + champs).
  route("_cms/components", "routes/cms-components.tsx"),

  // Pages légales et informatives, liées depuis le footer.
  route("plan-du-site", "routes/plan-du-site.tsx"),
  route("accessibilite", "routes/accessibilite.tsx"),
  route("mentions-legales", "routes/mentions-legales.tsx"),
  route("politique-de-confidentialite", "routes/politique-de-confidentialite.tsx"),
  route("statistiques", "routes/statistiques.tsx"),

  route("results/:userScoringId", "routes/results.tsx"),
  route("results/:userScoringId/missions/:missionId", "routes/mission-detail.tsx", { id: "mission-detail-from-results" }),
  route("missions/:missionId", "routes/mission-detail.tsx", { id: "mission-detail-standalone" }),
  route("missions", "routes/missions.tsx"),

  // Blog (Strapi) : liste /actualites, catégorie /actualites/categorie/<slug> et article /actualites/<slug>. Avant le splat ci-dessous, qui l'aurait pris pour une page.
  route("actualites", "routes/blog.tsx", { id: "blog-list" }),
  route("actualites/categorie/:slug", "routes/blog.tsx", { id: "blog-category" }),
  route("actualites/:slug", "routes/blog-article.tsx"),
  // Fichiers d'une vidéo, tirés de son .vtt : transcript à télécharger et sous-titres (même origine que la page, sans réglage CORS du bucket).
  route("actualites/:slug/transcription.txt", "routes/blog-video-file.ts", { id: "video-transcription" }),
  route("actualites/:slug/sous-titres.vtt", "routes/blog-video-file.ts", { id: "video-subtitles" }),
  route("actualites/:slug/video.json", "routes/blog-video-file.ts", { id: "video-data" }),

  // Dispositifs d'engagement (Strapi) : liste /dispositifs et page /dispositifs/<slug>. Avant le splat, comme le blog.
  route("dispositifs", "routes/dispositifs.tsx"),
  route("dispositifs/:slug", "routes/dispositif.tsx"),

  // CMS (Strapi) : pages composées de blocs (landings, pages éditoriales) servies à la racine, slug avec « / » possible.
  // Splat en dernier recours : toute route ci-dessus l'emporte. Premiers segments réservés : cms/src/api/page/reserved-slugs.ts.
  route("*", "routes/cms-page.tsx"),
] satisfies RouteConfig;
