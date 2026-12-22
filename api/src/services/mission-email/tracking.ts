export const MISSIONS_LISTING_CAMPAIGN = "ttm_missions_listing";
export const SINGLE_MISSION_CAMPAIGN = "ttm_mission_saved";
export const MISSION_EMAIL_CAMPAIGNS = [MISSIONS_LISTING_CAMPAIGN, SINGLE_MISSION_CAMPAIGN] as const;
export type MissionEmailCampaign = (typeof MISSION_EMAIL_CAMPAIGNS)[number];

// Zone de clic dans l'email (encadré ou bouton « Voir la mission » de la mission gardée, numéro de la carte dans la
// sélection). Paramètre interne `email_link`, enregistré avec le clic mais pas transmis à l'annonceur : les UTM restent
// ceux du ticket tracking des emails transactionnels.
export const MISSION_CARD_LINK = "carte-mission";
export const MISSION_BUTTON_LINK = "bouton-voir-mission";
export const MISSION_EMAIL_LINKS = [
  MISSION_CARD_LINK,
  MISSION_BUTTON_LINK,
  "carte-mission-1",
  "carte-mission-2",
  "carte-mission-3",
  "carte-mission-4",
  "carte-mission-5",
  "carte-mission-6",
] as const;
export type MissionEmailLink = (typeof MISSION_EMAIL_LINKS)[number];

export const getMissionEmailUtms = (campaign: MissionEmailCampaign) => ({
  utm_source: "brevo",
  utm_medium: "email",
  utm_content: "transac",
  utm_campaign: campaign,
});

export const addMissionEmailTracking = (url: URL, campaign: MissionEmailCampaign, emailLink?: MissionEmailLink) => {
  for (const [key, value] of Object.entries(getMissionEmailUtms(campaign))) {
    url.searchParams.set(key, value);
  }
  if (emailLink) {
    url.searchParams.set("email_link", emailLink);
  }
  return url.toString();
};
