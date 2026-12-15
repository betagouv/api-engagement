import type { NewsletterSignupSource } from "@engagement/dto";

export type BrevoHttpMethod = "DELETE" | "GET" | "PATCH" | "POST" | "PUT";

export type BrevoRequestBody = Record<string, any>;

export type BrevoApiResponse<T = any> = {
  ok: boolean;
  status?: number;
  data: T;
};

export type EmailOptions = {
  params: Record<string, any>;
  emailTo: string[];
  subject?: string;
  emailBcc?: string[];
  replyTo?: string;
  attachment?: any;
  tags?: string[];
};

export type EmailRecipient = {
  email: string;
};

export type EmailBody = {
  subject?: string;
  templateId?: number;
  params?: Record<string, any>;
  to: EmailRecipient[];
  bcc?: EmailRecipient[];
  replyTo?: EmailRecipient;
  attachment?: any;
  tags?: string[];
};

export type CreateOrUpdateContactParams = {
  email: string;
  userScoringId?: string;
  distinctId?: string;
  missionAlertEnabled: boolean;
  listIds: number[];
  signupSource?: NewsletterSignupSource;
};

export type ContactAttributes = {
  DISTINCT_ID?: string;
  MISSION_ALERT_ENABLED: boolean;
  USER_SCORING_ID?: string;
  SIGNUP_SOURCE?: NewsletterSignupSource;
  QUIZ_SESSION_ID?: string;
};

export type ContactBody = {
  email: string;
  updateEnabled: boolean;
  listIds: number[];
  attributes: ContactAttributes;
};
