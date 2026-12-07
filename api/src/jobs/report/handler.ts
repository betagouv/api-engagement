import { SENDINBLUE_APIKEY, SLACK_CRON_CHANNEL_ID } from "@/config";
import { captureException } from "@/error";
import { BaseHandler } from "@/jobs/base/handler";
import { REPORT_BREVO_TEMPLATE_IDS } from "@/jobs/report/config";
import { generateReports } from "@/jobs/report/generate";
import { sendReports } from "@/jobs/report/send";
import { JobResult } from "@/jobs/types";
import { postMessage } from "@/services/slack";

export interface ReportJobPayload {
  dryRun?: boolean;
  // Optional: restrict generation/sending to a single publisher ID
  publisherId?: string;
  overrideEmail?: string;
}

export interface ReportJobResult extends JobResult {}

export class ReportHandler implements BaseHandler<ReportJobPayload, ReportJobResult> {
  name = "Génération des rapports d'impact";

  async handle(payload: ReportJobPayload): Promise<ReportJobResult> {
    const dryRun = payload?.dryRun ?? false;
    const publisherId = payload?.publisherId;
    const start = new Date();
    let jobMessage = "Reports sent successfully";
    console.log(`[Report] Starting at ${start.toISOString()}`);
    try {
      const overrideEmail = z.string().trim().pipe(z.email()).optional().parse(payload?.overrideEmail);
      if (overrideEmail && !publisherId?.trim()) {
        throw new Error("publisherId is required when using overrideEmail");
      }
      if (!dryRun && !SENDINBLUE_APIKEY) {
        throw new Error("Brevo API key must be configured to send reports");
      }
      const period = new Date(start.getFullYear(), start.getMonth() - 1, 1);
      const month = period.getMonth();
      const year = period.getFullYear();

      console.log(`[Report] Generating report for ${year}-${month}${publisherId ? ` (single publisher: ${publisherId})` : ""}`);
      const generationRes = await generateReports(year, month, publisherId);
      console.log(`[Report] Generated ${generationRes.count} report with ${generationRes.errors.length} errors`);
      if (generationRes.errors.length > 0) {
        console.error(`[Report] Errors`, JSON.stringify(generationRes.errors, null, 2));
        captureException(`Report generation with failure`, `Errors while genrating report`);
      }

      if (dryRun) {
        console.log(`[Report] Dry-run mode enabled - skipping email sending and Slack notification`);
        generationRes.reports.forEach((report) => {
          console.log(`[Report][Dry-run] ${report.publisherName} (${report.publisherId}) - status: ${report.status}`);
          console.dir(report.data, { depth: null });
        });
        jobMessage = `Reports generated in dry-run mode (${generationRes.count} processed)`;
      } else {
        console.log(`[Report] Sending report for ${year}-${month}${publisherId ? ` (single publisher: ${publisherId})` : ""}`);
        const sendingRes = await sendReports(REPORT_BREVO_TEMPLATE_IDS, year, month, publisherId, overrideEmail);
        console.log(`[Report] Sent ${sendingRes.count} report, ${sendingRes.skipped.length} skipped and ${sendingRes.errors.length} errors`);
        if (sendingRes.errors.length > 0) {
          console.error(`[Report] Errors`, JSON.stringify(sendingRes.errors, null, 2));
          captureException(`Report sending with failure`, `Errors while sending report`);
        }
        if (overrideEmail) {
          return {
            success: sendingRes.count === 1,
            timestamp: new Date(),
            message: sendingRes.count ? "Report sent to the override recipient" : "No report sent to the override recipient",
          };
        }
        console.log(`[Report] Sending slack message for ${year}-${month}`);

        await postMessage(
          {
            title: `Rapports d'impact du ${month + 1 < 10 ? `0${month + 1}` : month + 1}/${year} générés et envoyés`,
            text: `Rapport générés: ${generationRes.count}, emails envoyés: ${sendingRes.count}, non envoyés: ${sendingRes.skipped.length}, erreurs: ${generationRes.errors.length + sendingRes.errors.length}\n\nListe des rapports d'impact du mois [ici](https://app.api-engagement.beta.gouv.fr/admin-report?month=${month}&year=${year})`,
          },
          SLACK_CRON_CHANNEL_ID
        );
      }
    } catch (error: any) {
      console.error(error);
      captureException(`Report generation failed`, `${error.message} while generating report`);

      return {
        success: false,
        timestamp: new Date(),
        message: error.message,
      };
    }

    console.log(`[Report] Ended at ${new Date().toISOString()} in ${(Date.now() - start.getTime()) / 1000}s`);
    return {
      success: true,
      timestamp: new Date(),
      message: jobMessage,
    };
  }
}
import { z } from "zod";
