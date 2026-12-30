import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  sanitizeMiniAppNextPath,
  verifyTelegramWebAppInitData,
} from "@/lib/telegramWebApp";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  if (!botToken) {
    return NextResponse.json(
      { error: "Telegram Mini App is not configured on the server." },
      { status: 503 }
    );
  }

  let body: { initData?: unknown; next?: unknown } | null = null;
  try {
    body = (await request.json()) as { initData?: unknown; next?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const initData = typeof body?.initData === "string" ? body.initData : "";
  const nextRaw = typeof body?.next === "string" ? body.next : null;

  if (!initData || initData.length > 8192) {
    return NextResponse.json(
      { error: "Could not verify Telegram session. Please reopen from the bot." },
      { status: 401 }
    );
  }

  const verified = verifyTelegramWebAppInitData(initData, botToken);
  if (!verified) {
    return NextResponse.json(
      { error: "Could not verify Telegram session. Please reopen from the bot." },
      { status: 401 }
    );
  }

  try {
    const connection = await prisma.telegramConnection.findUnique({
      where: { chatId: verified.telegramUserId },
      include: {
        user: {
          select: { id: true, role: true },
        },
      },
    });

    if (!connection?.user) {
      return NextResponse.json(
        {
          linked: false,
          error:
            "Your Telegram account is not linked to Tinat yet. Open Settings → Apps → Connect Telegram on tinat.et first.",
        },
        { status: 403 }
      );
    }

    const token = await createSession(connection.user.id);
    const redirectTo = sanitizeMiniAppNextPath(nextRaw, connection.user.role);

    const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
    const isHttps =
      forwardedProto === "https" ||
      request.url.startsWith("https://") ||
      (process.env.NODE_ENV === "production" &&
        (process.env.APP_URL?.startsWith("https://") ?? false));

    const response = NextResponse.json({ ok: true, linked: true, redirectTo });
    response.cookies.set("tinat_session", token, {
      httpOnly: true,
      secure: isHttps,
      // Telegram Web runs inside an iframe on web.telegram.org, so SameSite=None is required over HTTPS
      sameSite: isHttps ? "none" : "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("[Telegram] webapp-auth error:", error);
    return NextResponse.json(
      { error: "Could not sign in via Telegram right now." },
      { status: 500 }
    );
  }
}
