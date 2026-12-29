import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  getTelegramChannelId,
  isTelegramConfigured,
  sendTelegramPhoto,
} from "@/lib/telegram";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (auth.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  return NextResponse.json({
    configured: isTelegramConfigured(),
    channel: getTelegramChannelId(),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (auth.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Admin access required." }, { status: 403 });
  }

  if (!isTelegramConfigured()) {
    return NextResponse.json(
      { error: "Telegram bot is not configured on the server." },
      { status: 503 }
    );
  }

  const { id } = await params;
  const study = await prisma.study.findFirst({
    where: { id, ...NON_FORM_STUDY_WHERE },
    select: {
      id: true,
      title: true,
      category: true,
      rewardCredits: true,
      participantTarget: true,
      estimatedMinutes: true,
      status: true,
      researcher: { select: { name: true, institution: true } },
    },
  });

  if (!study) {
    return NextResponse.json({ error: "Study not found." }, { status: 404 });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const imageFile = formData.get("image");
  if (!(imageFile instanceof Blob) || imageFile.size === 0) {
    return NextResponse.json({ error: "Announcement image is required." }, { status: 400 });
  }
  if (imageFile.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: "Image must be 8 MB or smaller." }, { status: 400 });
  }
  if (imageFile.type && !ALLOWED_IMAGE_TYPES.has(imageFile.type)) {
    return NextResponse.json({ error: "Only PNG, JPEG, or WebP images are supported." }, { status: 400 });
  }

  const rawCaption = formData.get("caption");
  const customCaption = typeof rawCaption === "string" ? rawCaption.trim() : "";

  let captionHtml = "";
  if (customCaption) {
    captionHtml = escapeTelegramHtml(customCaption.slice(0, 1000));
  } else {
    const rewardLine =
      study.rewardCredits > 0 ? `${study.rewardCredits} TC reward` : "Open participation";
    const targetLine =
      study.participantTarget > 0 ? ` · Target: ${study.participantTarget}` : "";
    const timeLine = study.estimatedMinutes ? ` · ~${study.estimatedMinutes} min` : "";
    captionHtml = [
      `<b>${escapeTelegramHtml(study.title)}</b>`,
      study.category ? `<i>${escapeTelegramHtml(study.category)}</i>` : "",
      `Led by ${escapeTelegramHtml(study.researcher.name)}${study.researcher.institution ? ` · ${escapeTelegramHtml(study.researcher.institution)}` : ""}`,
      `${rewardLine}${targetLine}${timeLine}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const channelId = getTelegramChannelId();
  const baseUrl = getAppBaseUrl();
  const studyUrl = `${baseUrl}/participant/studies/${study.id}`;

  const result = await sendTelegramPhoto(
    channelId,
    imageFile,
    `tinat-study-${study.id}.png`,
    captionHtml,
    {
      text: "View & Participate",
      url: studyUrl,
    }
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.error ||
          `Could not post to ${channelId}. Make sure your bot is added as an Admin with Post Messages permission.`,
      },
      { status: 502 }
    );
  }

  try {
    await logActivity({
      userId: auth.user.id,
      action: "ADMIN_TELEGRAM_ANNOUNCED",
      description: `Posted study "${study.title}" announcement to ${channelId}.`,
      resourceId: study.id,
      resourceType: "Study",
      metadata: {
        channel: channelId,
        messageId: result.messageId ?? null,
      },
    });
  } catch (err) {
    console.error("[Telegram] Failed to log ADMIN_TELEGRAM_ANNOUNCED:", err);
  }

  return NextResponse.json({
    ok: true,
    channel: channelId,
    messageId: result.messageId ?? null,
  });
}
