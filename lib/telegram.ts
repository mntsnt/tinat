import crypto from "crypto";
import { prisma } from "./prisma";
import { CANONICAL_SITE_URL, resolvePublicBaseUrl } from "./siteUrl";

export interface TelegramInlineButton {
  text: string;
  url?: string;
  webAppUrl?: string;
  callbackData?: string;
}

export type TelegramInlineKeyboard = TelegramInlineButton[][];

export function sanitizeTelegramButtonUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function truncateTelegramText(htmlText: string, maxLength = 4096): string {
  if (htmlText.length <= maxLength) return htmlText;
  const safeLimit = Math.max(1, maxLength - 1);
  let cut = htmlText.slice(0, safeLimit);
  // Avoid cutting in the middle of an open HTML tag or entity
  const lastOpenTag = cut.lastIndexOf("<");
  const lastCloseTag = cut.lastIndexOf(">");
  if (lastOpenTag > lastCloseTag) {
    cut = cut.slice(0, lastOpenTag);
  }
  const lastAmp = cut.lastIndexOf("&");
  const lastSemi = cut.lastIndexOf(";");
  if (lastAmp > lastSemi && cut.length - lastAmp <= 10) {
    cut = cut.slice(0, lastAmp);
  }
  return `${cut.trimEnd()}…`;
}

function toTelegramReplyMarkup(
  keyboard?: TelegramInlineKeyboard
): { inline_keyboard: Array<Array<Record<string, unknown>>> } | undefined {
  if (!keyboard || keyboard.length === 0) return undefined;
  const rows = keyboard
    .map((row) =>
      row
        .map((btn): Record<string, unknown> | null => {
          const text = btn.text.trim();
          if (!text) return null;
          if (btn.callbackData) {
            return { text, callback_data: btn.callbackData.slice(0, 64) };
          }
          if (btn.webAppUrl) {
            const safeUrl = sanitizeTelegramButtonUrl(btn.webAppUrl);
            if (!safeUrl) return null;
            if (safeUrl.startsWith("https://")) {
              return { text, web_app: { url: safeUrl } };
            }
            return { text, url: safeUrl };
          }
          if (btn.url) {
            const safeUrl = sanitizeTelegramButtonUrl(btn.url);
            if (!safeUrl) return null;
            return { text, url: safeUrl };
          }
          return null;
        })
        .filter((item): item is Record<string, unknown> => item !== null)
    )
    .filter((row) => row.length > 0);
  if (rows.length === 0) return undefined;
  return { inline_keyboard: rows };
}

async function cleanupBlockedConnection(chatId: string | number, status: number, body: string): Promise<void> {
  if (
    status === 403 &&
    (body.includes("bot was blocked by the user") || body.includes("user is deactivated"))
  ) {
    try {
      await prisma.telegramConnection.deleteMany({ where: { chatId: String(chatId) } });
      console.warn(`[Telegram] Removed blocked/deactivated connection for chatId ${chatId}`);
    } catch (err) {
      console.error("[Telegram] Failed to remove blocked connection:", err);
    }
  }
}

export async function sendTelegramChatAction(
  chatId: string | number,
  action: "typing" | "upload_document" | "upload_photo"
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendChatAction`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: String(chatId), action }),
      signal: controller.signal,
    });
  } catch {
    // Best-effort typing/upload indicator
  } finally {
    clearTimeout(timeout);
  }
}

export function isTelegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
}

export function getTelegramBotUsername(): string {
  return (process.env.TELEGRAM_BOT_USERNAME || "").trim().replace(/^@/, "");
}

export function getTelegramChannelId(): string {
  const configured = (process.env.TELEGRAM_CHANNEL_ID || "").trim();
  return configured || "@tinat_et";
}

export function getAppBaseUrl(): string {
  return resolvePublicBaseUrl(
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || CANONICAL_SITE_URL
  );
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
    keyboard?: TelegramInlineKeyboard;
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
      text: truncateTelegramText(htmlText, 4096),
      parse_mode: "HTML",
      disable_web_page_preview: options?.disableWebPagePreview ?? true,
    };

    const replyMarkup = toTelegramReplyMarkup(
      options?.keyboard ?? (options?.button ? [[options.button]] : undefined)
    );
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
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
      await cleanupBlockedConnection(chatId, res.status, body);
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

export async function editTelegramMessage(
  chatId: string | number,
  messageId: number,
  htmlText: string,
  options?: {
    keyboard?: TelegramInlineKeyboard;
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
      message_id: messageId,
      text: truncateTelegramText(htmlText, 4096),
      parse_mode: "HTML",
      disable_web_page_preview: options?.disableWebPagePreview ?? true,
    };
    const replyMarkup = toTelegramReplyMarkup(options?.keyboard);
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      // "message is not modified" happens when tapping the same tab button twice
      if (body.includes("message is not modified")) return true;
      console.error(`[Telegram] editMessageText failed (${res.status}):`, body.slice(0, 250));
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function answerTelegramCallbackQuery(
  callbackQueryId: string,
  text?: string
): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        ...(text ? { text: text.slice(0, 200) } : {}),
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-fatal
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendTelegramPhotoUrl(
  chatId: string | number,
  photoUrl: string,
  captionHtml: string,
  options?: {
    keyboard?: TelegramInlineKeyboard;
  }
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const payload: Record<string, unknown> = {
      chat_id: String(chatId),
      photo: photoUrl,
      caption: truncateTelegramText(captionHtml, 1024),
      parse_mode: "HTML",
    };
    const replyMarkup = toTelegramReplyMarkup(options?.keyboard);
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.error(`[Telegram] sendPhotoUrl failed (${res.status}):`, body.slice(0, 250));
      await cleanupBlockedConnection(chatId, res.status, body);
      return false;
    }
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendTelegramPhoto(
  chatId: string | number,
  photo: Blob,
  filename: string,
  captionHtml: string,
  button?: TelegramInlineButton
): Promise<{ ok: boolean; error?: string; messageId?: number }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return { ok: false, error: "Telegram bot token is not configured on the server." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("photo", photo, filename);
    if (captionHtml.trim()) {
      form.append("caption", truncateTelegramText(captionHtml, 1024));
      form.append("parse_mode", "HTML");
    }
    if (button) {
      const replyMarkup = toTelegramReplyMarkup([[button]]);
      if (replyMarkup) {
        form.append("reply_markup", JSON.stringify(replyMarkup));
      }
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });

    const payload = (await res.json().catch(() => null)) as
      | { ok?: boolean; description?: string; result?: { message_id?: number } }
      | null;

    if (!res.ok || !payload?.ok) {
      const description = payload?.description || `Telegram API error (${res.status})`;
      console.error(`[Telegram] sendPhoto failed (${res.status}):`, description);
      return { ok: false, error: description };
    }

    return { ok: true, messageId: payload.result?.message_id };
  } catch (error) {
    console.error("[Telegram] sendPhoto error:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to reach Telegram API.",
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function sendTelegramDocument(
  chatId: string | number,
  fileBuffer: Buffer,
  filename: string,
  mimeType: string,
  options?: {
    captionHtml?: string;
    button?: TelegramInlineButton;
    keyboard?: TelegramInlineKeyboard;
  }
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return { ok: false, error: "Telegram bot token is not configured on the server." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);

  try {
    const form = new FormData();
    form.append("chat_id", String(chatId));
    const blob = new Blob([new Uint8Array(fileBuffer)], { type: mimeType });
    form.append("document", blob, filename);

    if (options?.captionHtml?.trim()) {
      form.append("caption", truncateTelegramText(options.captionHtml, 1024));
      form.append("parse_mode", "HTML");
    }

    const replyMarkup = toTelegramReplyMarkup(
      options?.keyboard ?? (options?.button ? [[options.button]] : undefined)
    );
    if (replyMarkup) {
      form.append("reply_markup", JSON.stringify(replyMarkup));
    }

    const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });

    const payload = (await res.json().catch(() => null)) as
      | { ok?: boolean; description?: string }
      | null;

    if (!res.ok || !payload?.ok) {
      const description = payload?.description || `Telegram API error (${res.status})`;
      console.error(`[Telegram] sendDocument failed (${res.status}):`, description);
      return { ok: false, error: description };
    }

    return { ok: true };
  } catch (error) {
    console.error("[Telegram] sendDocument error:", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to send document.",
    };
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
