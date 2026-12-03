import { warningService } from "@/services/warning";

import { ingestAlerts } from "./ingest";
import { refreshSlackMessage } from "./notifiers/slack";
import { MetabaseAlertProvider } from "./providers/metabase";
import { sendResolutionNotifications } from "./resolution-notifications";
import type { AlertBatch, AlertProvider } from "./types";

// Sources d'alertes supportées, par nom : `POST /warning/webhook/:source`.
export const alertProviders: Record<string, AlertProvider> = {
  metabase: new MetabaseAlertProvider(),
};

export const getAlertProvider = (source: string): AlertProvider | undefined => (Object.prototype.hasOwnProperty.call(alertProviders, source) ? alertProviders[source] : undefined);

export const processAlertBatch = async (batch: AlertBatch, source: string) => {
  if (batch.action === "ingest") {
    const summary = await ingestAlerts(batch.alerts, source);
    return { ...summary, received: batch.received };
  }

  let resolved = 0;
  for (const { lastOccurrenceAt, ...key } of batch.alerts) {
    if (await warningService.resolveAutomatically(key, lastOccurrenceAt)) {
      resolved++;
      await Promise.all([sendResolutionNotifications(key.id, lastOccurrenceAt), refreshSlackMessage(key.id)]);
    }
  }
  return { received: batch.received, resolved, skipped: batch.received - resolved };
};
