export const MISSIONS_LISTING_CAMPAIGN = "mail-selection-missions";
export const SINGLE_MISSION_CAMPAIGN = "mail-mission-gardee";
export const MISSION_EMAIL_CAMPAIGNS = [MISSIONS_LISTING_CAMPAIGN, SINGLE_MISSION_CAMPAIGN] as const;
export type MissionEmailCampaign = (typeof MISSION_EMAIL_CAMPAIGNS)[number];

// Zone de clic : encadré ou bouton « Voir la mission » de la mission gardée, numéro de la carte dans la sélection.
export const MISSION_CARD_CONTENT = "carte-mission";
export const MISSION_BUTTON_CONTENT = "bouton-voir-mission";
export const MISSION_EMAIL_CONTENTS = [
  MISSION_CARD_CONTENT,
  MISSION_BUTTON_CONTENT,
  "carte-mission-1",
  "carte-mission-2",
  "carte-mission-3",
  "carte-mission-4",
  "carte-mission-5",
  "carte-mission-6",
] as const;
export type MissionEmailContent = (typeof MISSION_EMAIL_CONTENTS)[number];

export const getMissionEmailUtms = (campaign: MissionEmailCampaign, content?: MissionEmailContent) => ({
  utm_source: "trouvetamission",
  utm_medium: "email",
  utm_campaign: campaign,
  ...(content ? { utm_content: content } : {}),
});

export const addMissionEmailTracking = (url: URL, campaign: MissionEmailCampaign, content?: MissionEmailContent) => {
  for (const [key, value] of Object.entries(getMissionEmailUtms(campaign, content))) {
    url.searchParams.set(key, value);
  }
  return url.toString();
};
