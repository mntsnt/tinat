import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { getCompletedStudyLinksForUser } from "@/lib/identity/linkService";
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  sendTelegramMessage,
  verifyTelegramWebhookSecret,
} from "@/lib/telegram";

export const dynamic = "force-dynamic";

type TelegramUpdate = {
  message?: {
    text?: string;
    chat?: {
      id: number;
      type?: string;
    };
    from?: {
      id: number;
      username?: string;
      first_name?: string;
    };
  };
};

function buildHelpText(role?: string | null): string {
  const base = [
    "<b>Tinat Bot Commands</b>",
    "/open — Open Tinat inside Telegram",
    "/studies — Browse open studies in Telegram",
    "/status — View your quick summary",
    "/wallet — View your Tinat Credits balance",
    "/unlink — Disconnect this Telegram chat",
    "/help — Show this help message",
  ];
  if (role === "RESEARCHER") {
    return [
      "<b>Tinat Bot Commands (Researcher)</b>",
      "/open — Open Tinat inside Telegram",
      "/status — Active studies, responses &amp; 7-day pace",
      "/studies — Open your studies workspace",
      "/wallet — View your Tinat Credits balance",
      "/unlink — Disconnect this Telegram chat",
      "/help — Show this help message",
    ].join("\n");
  }
  return base.join("\n");
}

export async function POST(request: Request) {
  if (!verifyTelegramWebhookSecret(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const message = update.message;
  if (!message?.chat?.id || typeof message.text !== "string") {
    return NextResponse.json({ ok: true });
  }

  // Only process private 1:1 user chats to avoid leaking account alerts into groups
  if (message.chat.type && message.chat.type !== "private") {
    return NextResponse.json({ ok: true });
  }

  const chatId = String(message.chat.id);
  const telegramUsername = message.from?.username?.trim() || null;
  const trimmed = message.text.trim();
  const [rawCommand, ...args] = trimmed.split(/\s+/);
  const command = rawCommand.toLowerCase().split("@")[0];
  const baseUrl = getAppBaseUrl();

  try {
    if (command === "/start") {
      const token = args[0]?.trim();
      if (!token) {
        const alreadyLinked = await prisma.telegramConnection.findUnique({
          where: { chatId },
          include: { user: { select: { name: true, role: true } } },
        });
        if (alreadyLinked?.user) {
          await sendTelegramMessage(
            chatId,
            `Welcome back, <b>${escapeTelegramHtml(alreadyLinked.user.name)}</b>.\n\n${buildHelpText(alreadyLinked.user.role)}`
          );
        } else {
          await sendTelegramMessage(
            chatId,
            "Welcome to <b>Tinat</b>.\n\nTo receive study, collector, and reply alerts, open <b>Settings &rarr; Notifications &rarr; Connect Telegram</b> on tinat.et.",
            { button: { text: "Open Tinat", url: baseUrl } }
          );
        }
        return NextResponse.json({ ok: true });
      }

      const linkToken = await prisma.telegramLinkToken.findUnique({
        where: { token },
        include: { user: { select: { id: true, name: true, role: true } } },
      });

      if (!linkToken || linkToken.usedAt || linkToken.expiresAt.getTime() < Date.now()) {
        await sendTelegramMessage(
          chatId,
          "This connect link has expired or was already used. Please generate a fresh link from <b>Settings &rarr; Notifications</b> on tinat.et."
        );
        return NextResponse.json({ ok: true });
      }

      await prisma.$transaction([
        // Ensure chatId is never linked to two Tinat accounts
        prisma.telegramConnection.deleteMany({
          where: {
            chatId,
            userId: { not: linkToken.userId },
          },
        }),
        prisma.telegramConnection.upsert({
          where: { userId: linkToken.userId },
          create: {
            userId: linkToken.userId,
            chatId,
            username: telegramUsername,
          },
          update: {
            chatId,
            username: telegramUsername,
            linkedAt: new Date(),
          },
        }),
        prisma.telegramLinkToken.update({
          where: { id: linkToken.id },
          data: { usedAt: new Date() },
        }),
      ]);

      await sendTelegramMessage(
        chatId,
        `Connected to <b>${escapeTelegramHtml(linkToken.user.name)}</b>.\nYou will now receive instant alerts from Tinat.\n\n${buildHelpText(linkToken.user.role)}`,
        { button: { text: "Open Tinat App", webAppUrl: `${baseUrl}/tg?next=/dashboard` } }
      );
      return NextResponse.json({ ok: true });
    }

    const connection = await prisma.telegramConnection.findUnique({
      where: { chatId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            role: true,
            wallet: { select: { balance: true } },
          },
        },
      },
    });
    const user = connection?.user ?? null;

    if (!user) {
      await sendTelegramMessage(
        chatId,
        "Your Telegram account is not linked to Tinat yet.\nOpen <b>Settings &rarr; Notifications &rarr; Connect Telegram</b> on tinat.et to link it.",
        { button: { text: "Open Tinat", url: baseUrl } }
      );
      return NextResponse.json({ ok: true });
    }

    if (command === "/help") {
      await sendTelegramMessage(chatId, buildHelpText(user.role));
      return NextResponse.json({ ok: true });
    }

    if (command === "/unlink") {
      await prisma.telegramConnection.deleteMany({
        where: { userId: user.id },
      });
      await sendTelegramMessage(
        chatId,
        "Your Telegram account has been disconnected from Tinat. You can reconnect anytime in Settings."
      );
      return NextResponse.json({ ok: true });
    }

    if (command === "/open") {
      const target =
        user.role === "RESEARCHER" ? "/researcher" : user.role === "PARTICIPANT" ? "/participant/studies" : "/dashboard";
      await sendTelegramMessage(chatId, "Tap below to open <b>Tinat</b> right inside Telegram.", {
        button: { text: "Open Tinat App", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent(target)}` },
      });
      return NextResponse.json({ ok: true });
    }

    if (command === "/wallet") {
      const balance = user.wallet?.balance ?? 0;
      const target = user.role === "RESEARCHER" ? "/researcher/studies" : "/participant/wallet";
      await sendTelegramMessage(
        chatId,
        `<b>Tinat Credits Balance</b>\n${balance.toLocaleString()} TC`,
        { button: { text: "Open Wallet", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent(target)}` } }
      );
      return NextResponse.json({ ok: true });
    }

    if (command === "/studies") {
      if (user.role === "RESEARCHER") {
        const count = await prisma.study.count({
          where: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        });
        await sendTelegramMessage(
          chatId,
          `You have <b>${count}</b> ${count === 1 ? "study" : "studies"} in your workspace.`,
          { button: { text: "Manage Studies", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent("/researcher/studies")}` } }
        );
      } else {
        const openCount = await prisma.study.count({
          where: {
            status: "ACTIVE",
            isPrivate: false,
            ...NON_FORM_STUDY_WHERE,
          },
        });
        await sendTelegramMessage(
          chatId,
          `There are <b>${openCount}</b> open public ${openCount === 1 ? "study" : "studies"} on Tinat right now.`,
          { button: { text: "Browse Studies", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent("/participant/studies")}` } }
        );
      }
      return NextResponse.json({ ok: true });
    }

    if (command === "/status") {
      if (user.role === "RESEARCHER") {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const [activeCount, totalResponses, weekResponses, pendingApps] = await Promise.all([
          prisma.study.count({
            where: { researcherId: user.id, status: "ACTIVE", ...NON_FORM_STUDY_WHERE },
          }),
          prisma.response.count({
            where: { study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE } },
          }),
          prisma.response.count({
            where: {
              submittedAt: { gte: sevenDaysAgo },
              study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
            },
          }),
          prisma.collectorApplication.count({
            where: {
              status: "PENDING",
              study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
            },
          }),
        ]);
        const lines = [
          `<b>Research Summary — ${escapeTelegramHtml(user.name)}</b>`,
          `Active studies: <b>${activeCount}</b>`,
          `Total responses: <b>${totalResponses}</b>`,
          `Last 7 days: <b>${weekResponses}</b>`,
          `Pending collector apps: <b>${pendingApps}</b>`,
        ];
        await sendTelegramMessage(chatId, lines.join("\n"), {
          button: { text: "Open Researcher Dashboard", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent("/researcher")}` },
        });
      } else {
        const [completedLinks, openCount] = await Promise.all([
          getCompletedStudyLinksForUser(user.id),
          prisma.study.count({
            where: { status: "ACTIVE", isPrivate: false, ...NON_FORM_STUDY_WHERE },
          }),
        ]);
        const balance = user.wallet?.balance ?? 0;
        const lines = [
          `<b>Participant Summary — ${escapeTelegramHtml(user.name)}</b>`,
          `Completed studies: <b>${completedLinks.length}</b>`,
          `Open public studies: <b>${openCount}</b>`,
          `Credits balance: <b>${balance.toLocaleString()} TC</b>`,
        ];
        await sendTelegramMessage(chatId, lines.join("\n"), {
          button: { text: "Open Participant Dashboard", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent("/participant")}` },
        });
      }
      return NextResponse.json({ ok: true });
    }

    await sendTelegramMessage(chatId, buildHelpText(user.role));
  } catch (error) {
    console.error("[Telegram] webhook error:", error);
  }

  return NextResponse.json({ ok: true });
}
