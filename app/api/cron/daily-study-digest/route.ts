import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendPlatformNotificationEmail } from "@/lib/emailService";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import {
  digestWindowStartFromDescription,
  formatDigestActivity,
} from "@/lib/email/digestWindow";
import { SITE_URL } from "@/lib/siteUrl";
import { shouldSendEmailNotification } from "@/lib/notificationPreferences";

const DIGEST_CLAIM_TIMEOUT_MS = 5 * 60 * 1000;
const PARTICIPANT_BATCH_SIZE = 100;
const EMAIL_CONCURRENCY = 5;

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization") || "";

  if (!secret || !authorization.startsWith("Bearer ")) return false;

  const provided = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

async function sendDigestToParticipant(userId: string): Promise<"sent" | "failed" | "skipped"> {
  const claim = await prisma.$transaction(async (tx) => {
    const lockedUser = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE;
    `;
    if (lockedUser.length === 0) return null;

    const recipient = await tx.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isVerified: true,
        platformConsentRecords: {
          orderBy: { acceptedAt: "desc" },
          take: 1,
          select: { optionalContactConsent: true },
        },
      },
    });

    if (
      !recipient ||
      recipient.role !== "PARTICIPANT" ||
      !recipient.isVerified ||
      !recipient.platformConsentRecords[0]?.optionalContactConsent
    ) {
      return null;
    }

    const latestSent = await tx.activityLog.findFirst({
      where: {
        userId,
        action: "PUBLIC_STUDY_DIGEST_SENT",
        resourceType: "PublicStudyDigest",
      },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const pending = await tx.activityLog.findFirst({
      where: {
        userId,
        action: {
          in: ["PUBLIC_STUDY_DIGEST_PENDING", "PUBLIC_STUDY_DIGEST_FAILED"],
        },
        resourceType: "PublicStudyDigest",
      },
      orderBy: { createdAt: "desc" },
    });

    if (
      pending?.action === "PUBLIC_STUDY_DIGEST_PENDING" &&
      Date.now() - pending.createdAt.getTime() < DIGEST_CLAIM_TIMEOUT_MS
    ) {
      return null;
    }

    const windowStart =
      latestSent?.createdAt ||
      digestWindowStartFromDescription(pending?.description) ||
      new Date(
        (pending?.createdAt.getTime() ?? Date.now()) -
          7 * 24 * 60 * 60 * 1000,
      );
    const publicationEvents = await tx.activityLog.findMany({
      where: {
        action: "PUBLIC_STUDY_PUBLISHED",
        createdAt: { gt: windowStart },
        resourceId: { not: null },
      },
      select: { resourceId: true },
    });
    const studyIds = Array.from(
      new Set(
        publicationEvents.flatMap((event) =>
          event.resourceId ? [event.resourceId] : [],
        ),
      ),
    );

    if (studyIds.length === 0) return null;

    const studies = await tx.study.findMany({
      where: {
        id: { in: studyIds },
        status: "ACTIVE",
        isPrivate: false,
        ...NON_FORM_STUDY_WHERE,
      },
      select: {
        id: true,
        title: true,
        description: true,
        category: true,
      },
      orderBy: { createdAt: "desc" },
    });

    if (studies.length === 0) return null;

    const marker = pending
      ? await tx.activityLog.update({
          where: { id: pending.id },
          data: {
            action: "PUBLIC_STUDY_DIGEST_PENDING",
            description: formatDigestActivity(
              "Scheduled public study digest queued",
              studies.length,
              windowStart,
            ),
          },
        })
      : await tx.activityLog.create({
          data: {
            userId,
            action: "PUBLIC_STUDY_DIGEST_PENDING",
            description: formatDigestActivity(
              "Scheduled public study digest queued",
              studies.length,
              windowStart,
            ),
            resourceType: "PublicStudyDigest",
          },
        });

    return {
      recipientName: recipient.name,
      recipientEmail: recipient.email,
      markerId: marker.id,
      studies,
      windowStart,
    };
  });

  if (!claim) return "skipped";

  try {
    if (!(await shouldSendEmailNotification(userId, "studyUpdates"))) {
      return "skipped";
    }
    const result = await sendPlatformNotificationEmail({
      to: claim.recipientEmail,
      name: claim.recipientName,
      subject: "New public research studies on Tinat",
      heading: "New studies to explore",
      message: `Here are ${claim.studies.length} recently published public ${claim.studies.length === 1 ? "study" : "studies"} you may be interested in.`,
      items: claim.studies.map((study) => ({
        title: study.title,
        description: study.category || study.description,
        href: `${SITE_URL}/participant/studies/${encodeURIComponent(study.id)}`,
        actionLabel: "View study",
      })),
    });

    await prisma.activityLog.update({
      where: { id: claim.markerId },
      data: {
        action: result.success
          ? "PUBLIC_STUDY_DIGEST_SENT"
          : "PUBLIC_STUDY_DIGEST_FAILED",
        description: formatDigestActivity(
          result.success
            ? "Scheduled public study digest sent"
            : "Scheduled public study digest delivery failed",
          claim.studies.length,
          claim.windowStart,
        ),
      },
    });

    return result.success ? "sent" : "failed";
  } catch (error) {
    await prisma.activityLog.update({
      where: { id: claim.markerId },
      data: {
        action: "PUBLIC_STUDY_DIGEST_FAILED",
        description: formatDigestActivity(
          "Scheduled public study digest delivery failed",
          claim.studies.length,
          claim.windowStart,
        ),
      },
    });
    throw error;
  }
}

export async function POST(request: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "Study digest scheduling is not configured." },
      { status: 503 },
    );
  }
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let cursorId: string | undefined;

  try {
    while (true) {
      const participants = await prisma.user.findMany({
        where: {
          role: "PARTICIPANT",
          isVerified: true,
          platformConsentRecords: {
            some: { optionalContactConsent: true },
          },
        },
        orderBy: { id: "asc" },
        take: PARTICIPANT_BATCH_SIZE,
        ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
        select: { id: true },
      });

      if (participants.length === 0) break;

      for (let index = 0; index < participants.length; index += EMAIL_CONCURRENCY) {
        const batch = participants.slice(index, index + EMAIL_CONCURRENCY);
        const results = await Promise.all(
          batch.map(async ({ id }) => {
            try {
              return await sendDigestToParticipant(id);
            } catch (error) {
              console.error(
                `[Study digest] Failed to process participant ${id}.`,
                error,
              );
              return "failed" as const;
            }
          }),
        );

        for (const result of results) {
          if (result === "sent") sent++;
          else if (result === "failed") failed++;
          else skipped++;
        }
      }

      cursorId = participants[participants.length - 1].id;
      if (participants.length < PARTICIPANT_BATCH_SIZE) break;
    }

    return NextResponse.json(
      { success: failed === 0, sent, failed, skipped },
      { status: failed === 0 ? 200 : 502 },
    );
  } catch (error) {
    console.error("[Study digest] Job failed.", error);
    return NextResponse.json(
      { error: "Study digest job failed.", sent, failed, skipped },
      { status: 500 },
    );
  }
}
