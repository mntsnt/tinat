import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  classifyNotificationCategory,
  getNotificationPreferences,
} from "@/lib/notificationPreferences";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [notifications, preferences] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: session.userId },
        orderBy: { createdAt: "desc" },
        take: 150,
      }),
      getNotificationPreferences(session.userId),
    ]);

    const filteredNotifications = preferences.inAppEnabled
      ? notifications.filter((notification) =>
          preferences[classifyNotificationCategory(notification.title, notification.message)],
        )
      : [];
    const visibleNotifications = filteredNotifications.slice(0, 30);
    const unreadCount = visibleNotifications.filter((notification) => !notification.isRead).length;

    return NextResponse.json({ notifications: visibleNotifications, unreadCount });
  } catch (error) {
    console.error("GET /api/notifications error:", error);
    return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { id, markAllRead, markAllAsRead } = body;

    if (markAllRead === true || markAllAsRead === true) {
      await prisma.notification.updateMany({
        where: { userId: session.userId, isRead: false },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true });
    }

    if (id && typeof id === "string") {
      await prisma.notification.updateMany({
        where: { id, userId: session.userId },
        data: { isRead: true },
      });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  } catch (error) {
    console.error("PATCH /api/notifications error:", error);
    return NextResponse.json({ error: "Failed to update notifications" }, { status: 500 });
  }
}
