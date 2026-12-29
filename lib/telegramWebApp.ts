import crypto from "crypto";

export interface VerifiedTelegramWebAppData {
  telegramUserId: string;
  username: string | null;
  firstName: string | null;
  authDate: number;
}

const MAX_AUTH_AGE_SECONDS = 24 * 60 * 60; // 24 hours

/**
 * Verifies Telegram Mini App `initData` using Telegram's official HMAC-SHA256 algorithm.
 * Returns null if the signature is invalid, missing, malformed, or stale.
 */
export function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string,
  nowEpochSeconds = Math.floor(Date.now() / 1000)
): VerifiedTelegramWebAppData | null {
  const cleanInitData = initData.trim();
  const cleanToken = botToken.trim();
  if (!cleanInitData || !cleanToken) return null;

  const params = new URLSearchParams(cleanInitData);
  const receivedHash = params.get("hash");
  if (!receivedHash || !/^[0-9a-f]{64}$/i.test(receivedHash)) {
    return null;
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key === "hash") return;
    pairs.push(`${key}=${value}`);
  });
  pairs.sort();
  const dataCheckString = pairs.join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(cleanToken)
    .digest();
  const expectedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHash, "hex");
  const receivedBuf = Buffer.from(receivedHash, "hex");
  if (expectedBuf.length !== receivedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, receivedBuf)) return null;

  const authDateRaw = params.get("auth_date");
  const authDate = authDateRaw ? Number(authDateRaw) : Number.NaN;
  if (!Number.isFinite(authDate) || authDate <= 0) return null;
  if (nowEpochSeconds - authDate > MAX_AUTH_AGE_SECONDS) return null;
  if (authDate - nowEpochSeconds > 300) return null; // Reject far-future timestamps

  const userJson = params.get("user");
  if (!userJson) return null;

  try {
    const user = JSON.parse(userJson) as {
      id?: number | string;
      username?: string;
      first_name?: string;
    };
    if (user.id === undefined || user.id === null || String(user.id).trim() === "") {
      return null;
    }
    return {
      telegramUserId: String(user.id),
      username: typeof user.username === "string" ? user.username.trim() || null : null,
      firstName: typeof user.first_name === "string" ? user.first_name.trim() || null : null,
      authDate,
    };
  } catch {
    return null;
  }
}

/**
 * Ensures Mini App `next` redirects remain strictly relative internal paths.
 */
export function sanitizeMiniAppNextPath(
  rawNext: string | null | undefined,
  role?: string | null
): string {
  const fallback =
    role === "RESEARCHER"
      ? "/researcher"
      : role === "PARTICIPANT"
        ? "/participant/studies"
        : "/dashboard";

  if (!rawNext || typeof rawNext !== "string") return fallback;
  const trimmed = rawNext.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  if (/^\/[a-z]+:/i.test(trimmed)) return fallback;
  return trimmed;
}
