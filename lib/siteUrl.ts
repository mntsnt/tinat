export const CANONICAL_SITE_URL = "https://tinat.et";

const TEMP_TUNNEL_OR_LOCAL_RE = /(ngrok|trycloudflare\.com|loca\.lt|localhost|127\.0\.0\.1)/i;

/**
 * Returns true if a URL or hostname points to localhost or a temporary dev tunnel (e.g. ngrok).
 */
export function isTempTunnelOrLocalUrl(value?: string | null): boolean {
  if (!value) return false;
  return TEMP_TUNNEL_OR_LOCAL_RE.test(value.trim());
}

/**
 * Resolves a safe public base URL for links, emails, SEO metadata, QR codes, and Telegram.
 * Never leaks ngrok, temporary tunnel, or localhost URLs when running in production.
 */
export function resolvePublicBaseUrl(rawUrl?: string | null): string {
  const cleaned = (rawUrl || "").trim().replace(/\/+$/, "");
  if (!cleaned) return CANONICAL_SITE_URL;
  if (process.env.NODE_ENV === "production" && isTempTunnelOrLocalUrl(cleaned)) {
    return CANONICAL_SITE_URL;
  }
  return cleaned;
}

export const SITE_URL = resolvePublicBaseUrl(
  process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || CANONICAL_SITE_URL
);
