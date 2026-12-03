import { APP_URL } from "@/config";
import { captureException } from "@/error";
import { sendTemplate, TEMPLATE_IDS } from "@/services/brevo/email";
import { userService } from "@/services/user";
import { warningService } from "@/services/warning";
import { formatDate } from "@/utils/date";

export const sendResolutionNotifications = async (warningId: string): Promise<void> => {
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
    const resolvedAtLabel = formatDate(warning.resolvedAt);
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
          itemLabel: warning.itemLabel,
          resolvedAtLabel,
          alertUrl: `${APP_URL}/admin-warning/alerts/${warningId}`,
        },
      });
    }
  } catch (error) {
    captureException(error, { extra: { warningId } });
  }
};
