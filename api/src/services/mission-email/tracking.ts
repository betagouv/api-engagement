export const MISSION_EMAIL_CAMPAIGNS = ["ttm_missions_listing", "ttm_mission_saved"] as const;
export type MissionEmailCampaign = (typeof MISSION_EMAIL_CAMPAIGNS)[number];

export const getMissionEmailUtms = (campaign: MissionEmailCampaign) => ({
  utm_source: "brevo",
  utm_medium: "email",
  utm_content: "transac",
  utm_campaign: campaign,
});

export const addMissionEmailTracking = (url: URL, campaign: MissionEmailCampaign) => {
  for (const [key, value] of Object.entries(getMissionEmailUtms(campaign))) {
    url.searchParams.set(key, value);
  }
  return url.toString();
};
