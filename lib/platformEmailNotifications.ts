import { prisma } from "@/lib/prisma";
import { escapeTelegramHtml, notifyUserByTelegram } from "@/lib/telegram";
import {
  sendPlatformNotificationEmail,
  type SendPlatformNotificationEmailParams,
} from "@/lib/emailService";
import { ADMIN_DATA_DELETION_EMAIL } from "@/lib/adminDeletionAccess";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { SITE_URL } from "@/lib/siteUrl";
import { shouldSendEmailNotification } from "@/lib/notificationPreferences";
import type { NotificationCategory } from "@/lib/notificationPreferences";

const STUDY_PROGRESS_MILESTONES = [25, 50, 75, 100] as const;
const EMAIL_CLAIM_TIMEOUT_MS = 5 * 60 * 1000;

export function getReachedStudyProgressMilestones(
  responseCount: number,
  participantTarget: number,
): number[] {
  if (
    !Number.isInteger(responseCount) ||
    responseCount < 0 ||
    !Number.isInteger(participantTarget) ||
    participantTarget <= 0
  ) {
    return [];
  }

  return STUDY_PROGRESS_MILESTONES.filter(
    (milestone) =>
      responseCount >= Math.ceil((participantTarget * milestone) / 100),
  );
}

export async function notifyPlatformAdminByEmail(
  notification: Omit<SendPlatformNotificationEmailParams, "to">,
  category: NotificationCategory = "securityAlerts",
): Promise<void> {
  try {
    const admin = await prisma.user.findUnique({
      where: { email: ADMIN_DATA_DELETION_EMAIL },
      select: { id: true },
    });
    if (admin && !(await shouldSendEmailNotification(admin.id, category))) {
      return;
    }
    const result = await sendPlatformNotificationEmail({
      ...notification,
      to: ADMIN_DATA_DELETION_EMAIL,
    });

    if (!result.success) {
      console.warn(
        `[Platform notifications] Admin email was not delivered: ${notification.subject}`,
      );
    }
  } catch (error) {
    console.error(
      `[Platform notifications] Failed to email admin: ${notification.subject}`,
      error,
    );
  }
}

export async function recordPublicStudyPublication(
  studyId: string,
  publisherId: string,
): Promise<void> {
  try {
    const publication = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Study" WHERE "id" = ${studyId} FOR UPDATE;
      `;

      const study = await tx.study.findFirst({
        where: {
          id: studyId,
          status: "ACTIVE",
          isPrivate: false,
          ...NON_FORM_STUDY_WHERE,
        },
        select: {
          id: true,
          title: true,
          category: true,
        },
      });

      if (!study) return null;

      const existing = await tx.activityLog.findFirst({
        where: {
          action: "PUBLIC_STUDY_PUBLISHED",
          resourceId: studyId,
          resourceType: "Study",
        },
        select: { id: true },
      });

      if (existing) return null;

      await tx.activityLog.create({
        data: {
          userId: publisherId,
          action: "PUBLIC_STUDY_PUBLISHED",
          description: `Public study published: ${study.title}`,
          resourceId: study.id,
          resourceType: "Study",
        },
      });

      return study;
    });

    if (!publication) return;

    await notifyPlatformAdminByEmail({
      subject: "A new public study is available on Tinat",
      heading: "New public study",
      message: "A research study has been published and is available to participants.",
      items: [{
        title: publication.title,
        description: publication.category || "Research study",
        href: `${SITE_URL}/participant/studies/${encodeURIComponent(publication.id)}`,
        actionLabel: "View study",
      }],
    });
  } catch (error) {
    console.error(
      `[Platform notifications] Failed to record publication for study ${studyId}.`,
      error,
    );
  }
}

export async function notifyResearcherStudyProgress(studyId: string): Promise<void> {
  try {
    const notifications = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "Study" WHERE "id" = ${studyId} FOR UPDATE;
      `;

      const study = await tx.study.findUnique({
        where: { id: studyId },
        include: {
          researcher: { select: { id: true, name: true, email: true } },
          _count: { select: { responses: true } },
        },
      });

      if (
        !study ||
        study.participantTarget <= 0 ||
        !study.researcher.email.trim()
      ) {
        return [];
      }

      const milestones = getReachedStudyProgressMilestones(
        study._count.responses,
        study.participantTarget,
      );
      const queued: Array<{
        activityId: string;
        researcherId: string;
        milestone: number;
        responseCount: number;
        participantTarget: number;
        researcherName: string;
        researcherEmail: string;
        studyTitle: string;
      }> = [];

      for (const milestone of milestones) {
        const resourceId = `${study.id}:${milestone}`;
        const existing = await tx.activityLog.findFirst({
          where: {
            userId: study.researcher.id,
            resourceId,
            resourceType: "StudyProgressEmail",
            action: {
              in: [
                "STUDY_PROGRESS_EMAIL_PENDING",
                "STUDY_PROGRESS_EMAIL_FAILED",
                "STUDY_PROGRESS_EMAIL_SENT",
              ],
            },
          },
          orderBy: { createdAt: "desc" },
        });

        if (existing?.action === "STUDY_PROGRESS_EMAIL_SENT") continue;
        if (
          existing?.action === "STUDY_PROGRESS_EMAIL_PENDING" &&
          Date.now() - existing.createdAt.getTime() < EMAIL_CLAIM_TIMEOUT_MS
        ) {
          continue;
        }

        const activity = existing
          ? await tx.activityLog.update({
              where: { id: existing.id },
              data: {
                action: "STUDY_PROGRESS_EMAIL_PENDING",
                description: `Email queued for ${milestone}% progress on study ${study.id}.`,
              },
            })
          : await tx.activityLog.create({
              data: {
                userId: study.researcher.id,
                action: "STUDY_PROGRESS_EMAIL_PENDING",
                description: `Email queued for ${milestone}% progress on study ${study.id}.`,
                resourceId,
                resourceType: "StudyProgressEmail",
              },
            });

        queued.push({
          activityId: activity.id,
          researcherId: study.researcher.id,
          milestone,
          responseCount: study._count.responses,
          participantTarget: study.participantTarget,
          researcherName: study.researcher.name,
          researcherEmail: study.researcher.email,
          studyTitle: study.title,
        });
      }

      return queued;
    });

    for (const notification of notifications) {
      // Optional Telegram milestone ping (runs regardless of email preference)
      void notifyUserByTelegram(
        notification.researcherId,
        `<b>Study Milestone: ${notification.milestone}% Reached</b>\n<i>${escapeTelegramHtml(notification.studyTitle)}</i>\n${notification.responseCount} of ${notification.participantTarget} responses collected.`,
        {
          text: "Open Analysis Studio",
          url: `${SITE_URL}/researcher/studies/${studyId}?view=visualizations`,
        }
      );

      try {
        if (!(await shouldSendEmailNotification(notification.researcherId, "studyUpdates"))) {
          continue;
        }
        const result = await sendPlatformNotificationEmail({
          to: notification.researcherEmail,
          name: notification.researcherName,
          subject: `Study progress: ${notification.milestone}% reached`,
          heading: "Study recruitment progress",
          message: `"${notification.studyTitle}" has reached ${notification.milestone}% of its participant target.`,
          items: [{
            title: `${notification.responseCount} of ${notification.participantTarget} responses`,
            href: `${SITE_URL}/researcher/studies`,
            actionLabel: "Open researcher dashboard",
          }],
        });

        await prisma.activityLog.update({
          where: { id: notification.activityId },
          data: {
            action: result.success
              ? "STUDY_PROGRESS_EMAIL_SENT"
              : "STUDY_PROGRESS_EMAIL_FAILED",
            description: result.success
              ? `Progress email sent for ${notification.milestone}% on study "${notification.studyTitle}".`
              : `Progress email delivery failed for ${notification.milestone}% on study "${notification.studyTitle}".`,
          },
        });

        if (!result.success) {
          console.warn(
            `[Platform notifications] Researcher progress email was not delivered for study ${studyId} at ${notification.milestone}%.`,
          );
        }
      } catch (error) {
        await prisma.activityLog.update({
          where: { id: notification.activityId },
          data: {
            action: "STUDY_PROGRESS_EMAIL_FAILED",
            description: `Progress email delivery failed for ${notification.milestone}% on study "${notification.studyTitle}".`,
          },
        });
        console.error(
          `[Platform notifications] Failed to email researcher about study ${studyId} progress.`,
          error,
        );
      }
    }
  } catch (error) {
    console.error(
      `[Platform notifications] Failed to process progress emails for study ${studyId}.`,
      error,
    );
  }
}
