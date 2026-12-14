import zod from "zod";

// Types d'alerte connus (ceux gérés par les vues `admin-warning` / `warnings`).
export const ALERT_TYPES = [
  "TRACKING_WARNING",
  "ERROR_WARNING",
  "EMPTY_WARNING",
  "VALIDATION_WARNING",
  "DELETION_WARNING",
  "CAMPAIGN_REDIRECTION_WARNING",
  "CAMPAIGN_CONVERSION_WARNING",
  "LOW_CONVERSION_WARNING",
  "WIDGET_REDIRECTION_WARNING",
  "WIDGET_CONVERSION_WARNING",
  "API_FREQUENCE_WARNING",
  "API_ERROR_WARNING",
  "WIDGET_IMPRESSION_WARNING",
  "ATTRIBUTES_TRACKING_WARNING",
  "FROZEN_FEED_WARNING",
] as const;

export const alertInputSchema = zod.object({
  type: zod.enum(ALERT_TYPES),
  publisherId: zod.string().min(1),
  title: zod.string().optional(),
  description: zod.string().optional(),
  // Clé de l'alerte (id du lien tracké, du widget...) : une alerte par (annonceur, type, clé) ; sans clé, une par (annonceur, type).
  itemId: zod.string().trim().min(1).optional(),
  // Libellé lisible de l'élément, affiché dans les notifications et le back-office.
  itemLabel: zod.string().optional(),
  procedureUrl: zod
    .string()
    .url()
    .regex(/^https:\/\//, "must be https")
    .optional(),
});
export type AlertInput = zod.infer<typeof alertInputSchema>;

export type AlertResolutionInput = {
  id: string;
  publisherId: string;
  type: AlertInput["type"];
  itemId: string | null;
  lastOccurrenceAt: Date;
};

export type AlertBatch = { action: "ingest"; alerts: AlertInput[]; received: number } | { action: "resolve"; alerts: AlertResolutionInput[]; received: number };

export type AlertParseResult = { success: true; data: AlertBatch } | { success: false; error: zod.ZodError | string };

// Une source d'alertes (Metabase, ...) : transforme le payload brut de son webhook en alertes, sans rien savoir de leur traitement.
export interface AlertProvider {
  // `received` : nombre d'éléments reçus dans le payload (lignes de résultat pour Metabase), toutes lignes confondues.
  parse(payload: unknown): AlertParseResult;
}
