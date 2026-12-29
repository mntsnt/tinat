import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { getTelegramBotUsername, isTelegramConfigured } from "@/lib/telegram";

const LINK_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const user = await prisma.user.findUnique({
    where: { id: auth.user.id },
    select: {
      telegramChatId: true,
      telegramUsername: true,
      telegramLinkedAt: true,
    },
  });

  return NextResponse.json({
    configured: isTelegramConfigured() && Boolean(getTelegramBotUsername()),
    botUsername: getTelegramBotUsername() || null,
    linked: Boolean(user?.telegramChatId),
    telegramUsername: user?.telegramUsername ?? null,
    linkedAt: user?.telegramLinkedAt?.toISOString() ?? null,
  });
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
}

export async function DELETE(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  await prisma.$transaction([
    prisma.user.update({
      where: { id: auth.user.id },
      data: {
        telegramChatId: null,
        telegramUsername: null,
        telegramLinkedAt: null,
      },
    }),
    prisma.telegramLinkToken.deleteMany({
      where: { userId: auth.user.id },
    }),
  ]);

  return NextResponse.json({ linked: false });
}
