import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const preferenceKeys = [
  "inAppEnabled",
  "emailEnabled",
  "studyUpdates",
  "assignments",
  "payouts",
  "securityAlerts",
] as const;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const preferences = await prisma.notificationPreferences.upsert({
    where: { userId: session.userId },
    update: {},
    create: { userId: session.userId },
  });

  return NextResponse.json({ preferences });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid preferences." }, { status: 400 });
  }

  const data: Record<string, boolean> = {};
  for (const key of preferenceKeys) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      if (typeof (body as Record<string, unknown>)[key] !== "boolean") {
        return NextResponse.json({ error: `${key} must be boolean.` }, { status: 400 });
      }
      data[key] = (body as Record<string, boolean>)[key];
    }
  }

  const preferences = await prisma.notificationPreferences.upsert({
    where: { userId: session.userId },
    update: data,
    create: { userId: session.userId, ...data },
  });

  return NextResponse.json({ preferences });
}
