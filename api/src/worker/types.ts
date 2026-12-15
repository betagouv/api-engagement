import { SIGNUP_SOURCES } from "@engagement/dto";
import { z } from "zod";

export const brevoContactSyncPayloadSchema = z.object({
  email: z.email(),
  distinctId: z.string().min(1).optional(),
  userScoringId: z.uuid().optional(),
  missionAlertEnabled: z.boolean(),
  listIds: z.array(z.number().int().positive()).min(1),
  signupSource: z.enum(SIGNUP_SOURCES).optional(),
});

export const missionPayloadSchema = z.object({
  missionId: z.string().min(1),
});

export const missionScoringPayloadSchema = z.object({
  missionId: z.string().min(1),
  missionEnrichmentId: z.string().min(1).optional(),
  force: z.boolean().optional(),
});

export const missionEnrichmentPayloadSchema = z.object({
  missionId: z.string().min(1),
  force: z.boolean().optional(),
});

export const taskEnvelopeSchema = z.object({
  type: z.string().min(1),
  payload: z.unknown(),
});

export type TaskEnvelope = z.infer<typeof taskEnvelopeSchema>;

export type TaskRegistryEntry<TSchema extends z.ZodTypeAny = z.ZodTypeAny> = {
  queueUrl: string;
  schema: TSchema;
  handler: (payload: z.infer<TSchema>) => Promise<void>;
};

export const defineTask = <TSchema extends z.ZodTypeAny>(entry: TaskRegistryEntry<TSchema>) => entry;

export const missionIndexPayloadSchema = z.object({
  missionId: z.string().min(1),
  action: z.enum(["upsert", "delete"]),
});

export const missionDiffusionPayloadSchema = z.object({
  missionId: z.string().min(1),
});

export const publisherDiffusionPayloadSchema = z.object({
  publisherId: z.string().min(1),
});
