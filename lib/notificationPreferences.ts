import { prisma } from "@/lib/prisma";

export type NotificationCategory =
  | "studyUpdates"
  | "assignments"
  | "payouts"
  | "securityAlerts";

export async function getNotificationPreferences(userId: string) {
  return prisma.notificationPreferences.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

export function classifyNotificationCategory(
  title: string,
  message: string,
): NotificationCategory {
  const text = `${title} ${message}`.toLowerCase();
  if (
    text.includes("payout") ||
    text.includes("withdraw") ||
    text.includes("payment") ||
    text.includes("telebirr")
  ) {
    return "payouts";
  }
  if (
    text.includes("security") ||
    text.includes("verification") ||
    text.includes("account compromised") ||
    text.includes("moderation") ||
    text.includes("unauthorized access")
  ) {
    return "securityAlerts";
  }
  if (
    text.includes("assign") ||
    text.includes("invitation") ||
    text.includes("collector") ||
    text.includes("participant")
  ) {
    return "assignments";
  }
  return "studyUpdates";
}

export async function shouldSendInAppNotification(
  userId: string,
  category: NotificationCategory,
) {
  const preferences = await getNotificationPreferences(userId);
  return preferences.inAppEnabled && preferences[category];
}

export async function shouldSendEmailNotification(
  userId: string,
  category: NotificationCategory,
) {
  const preferences = await getNotificationPreferences(userId);
  return preferences.emailEnabled && preferences[category];
}
