import type { WarningResolutionSource } from "@/db/core";

export const WARNING_STATUSES = ["TODO", "IN_PROGRESS", "RESOLVED", "IGNORED"] as const;
export type WarningStatus = (typeof WARNING_STATUSES)[number];
export const OPEN_WARNING_STATUSES: WarningStatus[] = ["TODO", "IN_PROGRESS", "IGNORED"];

export interface WarningAssignee {
  id: string;
  firstname: string;
  lastname: string | null;
  photo: string | null;
}

export interface WarningRecord {
  id: string;
  type: string;
  title: string | null;
  description: string | null;
  publisherId: string;
  publisherName: string | null;
  publisherLogo: string | null;
  seen: boolean;
  resolvedAt: Date | null;
  resolutionSource: WarningResolutionSource | null;
  ignoredAt: Date | null;
  /** Fin du délai « Ignorée » : `ignoredAt` + délai si l'alerte est ignorée, sinon la fin qu'aurait un passage en « Ignorée » maintenant. */
  ignoreUntil: Date;
  occurrences: number;
  status: WarningStatus;
  procedureUrl: string | null;
  itemId: string | null;
  itemLabel: string | null;
  notifiedAt: Date | null;
  slackChannelId: string | null;
  slackMessageTs: string | null;
  assignees: WarningAssignee[];
  createdAt: Date;
  updatedAt: Date;
}

export interface WarningCommentRecord {
  id: string;
  warningId: string;
  body: string;
  author: WarningAssignee | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface WarningOccurrenceRecord {
  id: string;
  warningId: string;
  source: string;
  title: string | null;
  description: string | null;
  createdAt: Date;
}

export interface WarningFindParams {
  /** Alertes non résolues. Ignoré si `status` est fourni. */
  open?: boolean;
  publisherId?: string;
  type?: string;
  /** `null` = alertes sans clé ; `undefined` = pas de filtre. */
  itemId?: string | null;
  status?: WarningStatus | WarningStatus[];
  assigneeId?: string;
  unassigned?: boolean;
  createdAtGte?: Date;
  createdAtLt?: Date;
  limit?: number;
  skip?: number;
}

export interface WarningCreateInput {
  type: string;
  title?: string | null;
  description?: string | null;
  publisherId: string;
  seen?: boolean;
  resolvedAt?: Date | null;
  occurrences?: number;
  status?: WarningStatus;
  procedureUrl?: string | null;
  itemId?: string | null;
  itemLabel?: string | null;
  assigneeIds?: string[];
  /** Origine de la réception (`metabase`, `job`...) : enregistre une ligne d'historique avec le titre et la description. */
  source?: string;
}

export interface WarningUpdatePatch {
  type?: string;
  title?: string | null;
  description?: string | null;
  publisherId?: string;
  seen?: boolean;
  resolvedAt?: Date | null;
  /** Lors d'une résolution, renseigne l'origine seulement si l'alerte est encore ouverte. */
  resolutionSource?: WarningResolutionSource;
  /** Rouvre une alerte ignorée à la date attendue et permet de la notifier à nouveau. */
  reopenIgnoredAt?: Date;
  occurrences?: number;
  /** Incrémente atomiquement `occurrences` (prioritaire sur `occurrences`). */
  occurrencesIncrement?: number;
  status?: WarningStatus;
  procedureUrl?: string | null;
  itemLabel?: string | null;
  /** Commentaire créé dans la même écriture que la mise à jour (atomique). */
  comment?: { authorId: string; body: string };
  /** Ajoute des assignés (sans doublon). */
  assigneeIds?: string[];
  /** Origine de la réception (`metabase`, `job`...) : avec `occurrences` / `occurrencesIncrement`, enregistre une ligne d'historique. */
  source?: string;
  /** Message Slack de l'alerte (pour le mettre à jour quand le statut change). */
  slackMessage?: { channelId: string; ts: string };
}
