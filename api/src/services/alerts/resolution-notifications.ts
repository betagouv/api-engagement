import { captureException } from "@/error";
import { sendTemplate, TEMPLATE_IDS } from "@/services/brevo/email";
import { userService } from "@/services/user";
import { warningService } from "@/services/warning";
import { formatDate } from "@/utils/date";

export const sendResolutionNotifications = async (warningId: string, lastOccurrenceAt: Date): Promise<void> => {
  const templateId = TEMPLATE_IDS.WARNING_RESOLUTION;
  if (!templateId) {
    return;
  }

  try {
    const warning = await warningService.findWarningById(warningId);
    if (!warning?.resolvedAt || warning.status !== "RESOLVED") {
      return;
    }

    const users = await Promise.all(warning.assignees.map(({ id }) => userService.findUserById(id)));
    const title = warning.title ?? warning.type;
    const publisherName = warning.publisherName ?? "Partenaire";
    const days = Math.floor((warning.resolvedAt.getTime() - lastOccurrenceAt.getTime()) / (24 * 60 * 60 * 1000));
    for (const user of users) {
      if (!user) {
        continue;
      }
      await sendTemplate(templateId, {
        emailTo: [user.email],
        subject: `[Alerte résolue] ${publisherName} : ${title}`,
        params: {
          firstname: user.firstname,
          publisherName,
          title,
          itemSuffix: warning.itemLabel ? ` — élément : ${warning.itemLabel}` : "",
          createdAtLabel: formatDate(warning.createdAt),
          lastOccurrenceAtLabel: formatDate(lastOccurrenceAt),
          daysSinceLastOccurrenceLabel: `${days} jour${days === 1 ? "" : "s"}`,
          alertUrl: `${APP_URL}/admin-warning/alerts/${warningId}`,
        },
      });
    }
  } catch (error) {
    captureException(error, { extra: { warningId } });
  }
};
import { APP_URL } from "@/config";
