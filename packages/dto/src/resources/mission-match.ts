import type { MissionDetailCompensation } from "./mission-browse";

export type MissionMatchMedia = {
  photo: string | null;
  domainLogo: string | null;
  organizationLogo: string | null;
  publisherLogo: string | null;
};

export type MissionMatchLocation = {
  city: string | null;
  closestLat: number | null;
  closestLon: number | null;
  closestAddress: string | null;
  addressId: string | null;
  // Distance (km) entre la localisation de l'utilisateur et l'adresse la plus proche de la mission.
  // Null si l'utilisateur n'a pas de localisation.
  distanceKm: number | null;
};

export type MissionMatchMission = {
  id: string;
  title: string;
  // Optionnel : les déploiements antérieurs de l'API ne renvoient pas encore ce champ.
  type?: "benevolat" | "volontariat_service_civique" | "volontariat_sapeurs_pompiers" | "volontariat_reserve_operationnelle" | "appele_service_national" | null;
  remote: "no" | "possible" | "full" | "local" | null;
  schedule: string | null;
  // Optionnel : les déploiements antérieurs de l'API ne renvoient pas encore ce champ.
  requirements?: string[];
  domain: string | null;
  domainOriginal: string | null;
  organizationName: string | null;
  publisherId: string | null;
  publisherName: string | null;
  media: MissionMatchMedia;
  location: MissionMatchLocation;
  compensation: MissionDetailCompensation | null;
  applicationUrl: string;
};

export type MissionMatchValue = {
  taxonomyKey: string;
  taxonomyValueKey: string;
  taxonomyValueLabel: string;
  enrichmentConfidence: number;
  scoringScore: number;
  // Présent uniquement lorsque GET /missions/match est appelé avec debug=true.
  evidence?: unknown;
};

export type MissionMatchScore = {
  missionScoringId: string;
  totalScore: number;
  taxonomyScore: number;
  geoScore: number | null;
  taxonomyScores: Record<string, number>;
  values: MissionMatchValue[];
};

export type MissionMatchItem = {
  mission: MissionMatchMission;
  match: MissionMatchScore;
};

export type MissionMatchUserValue = {
  taxonomyKey: string;
  taxonomyValueKey: string;
  taxonomyValueLabel: string;
  userScore: number;
};

export type MissionMatchUserLocation = {
  lat: number;
  lon: number;
};

export type MissionMatchResponse = {
  tookMs: number;
  // Version du moteur de matching effectivement utilisée ("m1" | "m2"). Optionnel pour rétro-compatibilité des clients.
  engineVersion?: string;
  items: MissionMatchItem[];
  // Optionnel : une plateform récente peut interroger une API plus ancienne qui ne renvoie pas ce champ.
  userValues?: MissionMatchUserValue[];
  // Localisation du scoring consulté (null sans localisation). Optionnel pour rétro-compatibilité.
  userLocation?: MissionMatchUserLocation | null;
  // Nombre de missions retournées, limité à 100.
  total: number;
  // Distance moyenne (km) entre l'utilisateur et les 5 premières missions recommandées.
  // Null sans localisation.
  avgDistanceKmTop5: number | null;
};
