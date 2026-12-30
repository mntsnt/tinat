import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { getTelegramBotUsername, isTelegramConfigured } from "@/lib/telegram";

const LINK_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const connection = await prisma.telegramConnection.findUnique({
      where: { userId: auth.user.id },
      select: {
        chatId: true,
        username: true,
        linkedAt: true,
      },
    });

    return NextResponse.json({
      configured: isTelegramConfigured() && Boolean(getTelegramBotUsername()),
      botUsername: getTelegramBotUsername() || null,
      linked: Boolean(connection?.chatId),
      telegramUsername: connection?.username ?? null,
      linkedAt: connection?.linkedAt?.toISOString() ?? null,
    });
  } catch (error) {
    console.error("[Telegram] GET /api/telegram/link error:", error);
    return NextResponse.json(
      { error: "Unable to check Telegram connection status right now." },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const botUsername = getTelegramBotUsername();
  if (!isTelegramConfigured() || !botUsername) {
    return NextResponse.json(
      { error: "Telegram bot is not configured on the server yet." },
      { status: 503 }
    );
  }

  const token = crypto.randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + LINK_TOKEN_TTL_MS);

  try {
    await prisma.$transaction([
      prisma.telegramLinkToken.deleteMany({
        where: {
          userId: auth.user.id,
          usedAt: null,
        },
      }),
      prisma.telegramLinkToken.create({
        data: {
          token,
          userId: auth.user.id,
          expiresAt,
        },
      }),
    ]);

    return NextResponse.json({
      url: `https://t.me/${botUsername}?start=${token}`,
      expiresAt: expiresAt.toISOString(),
    });
  } catch (error) {
    console.error("[Telegram] POST /api/telegram/link error:", error);
    return NextResponse.json(
      { error: "Could not create a Telegram link right now. Please try again." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    await prisma.$transaction([
      prisma.telegramConnection.deleteMany({
        where: { userId: auth.user.id },
      }),
      prisma.telegramLinkToken.deleteMany({
        where: { userId: auth.user.id },
      }),
    ]);

    return NextResponse.json({ linked: false });
  } catch (error) {
    console.error("[Telegram] DELETE /api/telegram/link error:", error);
    return NextResponse.json(
      { error: "Could not disconnect Telegram right now. Please try again." },
      { status: 500 }
    );
  }
}
