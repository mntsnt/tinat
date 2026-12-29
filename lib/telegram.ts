import crypto from "crypto";
import { prisma } from "./prisma";
import { SITE_URL } from "./siteUrl";

export interface TelegramInlineButton {
  text: string;
  url?: string;
  webAppUrl?: string;
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function getTelegramBotUsername(): string {
  return (process.env.TELEGRAM_BOT_USERNAME || "").trim().replace(/^@/, "");
}

export function getAppBaseUrl(): string {
  const configured = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || SITE_URL).trim();
  return configured.replace(/\/+$/, "");
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function verifyTelegramWebhookSecret(headerValue: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim() || "";
  const received = headerValue?.trim() || "";
  if (!expected || !received) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(received, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function sendTelegramMessage(
  chatId: string | number,
  htmlText: string,
  options?: {
    button?: TelegramInlineButton;
    disableWebPagePreview?: boolean;
  }
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const payload: Record<string, unknown> = {
      chat_id: String(chatId),
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: options?.disableWebPagePreview ?? true,
    };

    if (options?.button) {
      const btn = options.button;
      const inlineBtn =
        btn.webAppUrl && btn.webAppUrl.startsWith("https://")
          ? { text: btn.text, web_app: { url: btn.webAppUrl } }
          : { text: btn.text, url: btn.url || btn.webAppUrl };
      if (inlineBtn.url || "web_app" in inlineBtn) {
        payload.reply_markup = {
          inline_keyboard: [[inlineBtn]],
        };
      }
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[Telegram] sendMessage failed (${res.status}):`, body.slice(0, 300));
      return false;
    }
    return true;
  } catch (error) {
    console.error("[Telegram] sendMessage error:", error);
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function notifyUserByTelegram(
  userId: string,
  htmlText: string,
  button?: TelegramInlineButton
): Promise<boolean> {
  if (!isTelegramConfigured()) return false;

  try {
    const connection = await prisma.telegramConnection.findUnique({
      where: { userId },
      select: { chatId: true },
    });
    if (!connection?.chatId) return false;
    return await sendTelegramMessage(connection.chatId, htmlText, { button });
  } catch (error) {
    console.error("[Telegram] notifyUserByTelegram error:", error);
    return false;
  }
}
