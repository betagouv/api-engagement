import { PUBLISHER_IDS } from "@/config";
import type { NewsletterListChoice, NewsletterSignupSource } from "@engagement/dto";
import { createOrUpdateContact } from "./contact";
import type { CreateOrUpdateContactParams } from "./types";

const RECOMMENDATION_USERS_BREVO_LIST_ID = 22; // « Produit - Utilisateurs recommandations »
const NEWSLETTER_BREVO_LIST_ID = 23; // « Newsletter »
const FUTURE_RECOMMENDATIONS_BREVO_LIST_ID = 26; // « Recommandations futures »
const ACCOMPAGNATEURS_BREVO_LIST_ID = 27; // « Produit - Accompagnateurs »

// Listes correspondant aux choix proposés aux pages du CMS (champ `listesNewsletter`).
const NEWSLETTER_BREVO_LISTS_BY_CHOICE: Record<NewsletterListChoice, number[]> = {
  newsletter: [NEWSLETTER_BREVO_LIST_ID],
  newsletter_et_recommandations: [NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
};

// Listes Brevo par publisher autorise sur la route /newsletter, alimentees selon le point d'entree de l'inscription.
// `default` sert quand aucune source n'est fournie ou que le publisher n'a pas de listes dediees a cette source.
// Un publisher absent est refuse. Chaque liste est independante : l'utilisateur peut se desinscrire de l'une sans quitter les autres.
const NEWSLETTER_BREVO_LISTS_BY_PUBLISHER: Record<string, { default: number[] } & Partial<Record<NewsletterSignupSource, number[]>>> = {
  [PUBLISHER_IDS.PLATEFORME_ENGAGEMENT]: {
    default: [NEWSLETTER_BREVO_LIST_ID],
    quiz: [RECOMMENDATION_USERS_BREVO_LIST_ID, NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
    save_mission: [RECOMMENDATION_USERS_BREVO_LIST_ID, NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
    mission_detail: [RECOMMENDATION_USERS_BREVO_LIST_ID, NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
    result_list: [NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
    landing_page_reengagement_police_nationale: [NEWSLETTER_BREVO_LIST_ID, FUTURE_RECOMMENDATIONS_BREVO_LIST_ID],
    landing_accompagnateurs: [ACCOMPAGNATEURS_BREVO_LIST_ID],
  },
};

type SubscribeResult = { ok: true } | { ok: false; reason: "publisher_not_allowed" | "brevo_failed" };

type NewsletterSubscription = {
  email: string;
  publisherId: string;
  distinctId?: string;
  userScoringId?: string;
  missionAlertEnabled?: boolean;
  signupSource?: NewsletterSignupSource;
  newsletterLists?: NewsletterListChoice;
};

export const buildNewsletterContactParams = (params: NewsletterSubscription): CreateOrUpdateContactParams | null => {
  const lists = NEWSLETTER_BREVO_LISTS_BY_PUBLISHER[params.publisherId];
  if (!lists) {
    return null;
  }

  return {
    email: params.email,
    distinctId: params.distinctId,
    userScoringId: params.userScoringId,
    missionAlertEnabled: params.missionAlertEnabled ?? false,
    listIds: params.newsletterLists ? NEWSLETTER_BREVO_LISTS_BY_CHOICE[params.newsletterLists] : ((params.signupSource && lists[params.signupSource]) ?? lists.default),
    signupSource: params.signupSource,
  };
};

export const subscribeToNewsletter = async (params: NewsletterSubscription): Promise<SubscribeResult> => {
  const contact = buildNewsletterContactParams(params);
  if (!contact) {
    return { ok: false, reason: "publisher_not_allowed" };
  }

  const result = await createOrUpdateContact(contact);
  return result.ok ? { ok: true } : { ok: false, reason: "brevo_failed" };
};
