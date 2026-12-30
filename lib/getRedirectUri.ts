import {
  CANONICAL_SITE_URL,
  isTempTunnelOrLocalUrl,
  resolvePublicBaseUrl,
} from "./siteUrl";

/**
 * Resolves the public base URL and Google OAuth callback URI dynamically.
 * Handles production domains (e.g. https://tinat.et), reverse proxies, and local development.
 * Never leaks temporary dev tunnel URLs (e.g. ngrok) in production.
 */
export function getBaseUrl(request?: Request): string {
  const isProduction = process.env.NODE_ENV === "production";

  if (request) {
    const forwardedHost = request.headers.get("x-forwarded-host")?.trim();
    const forwardedProto = request.headers.get("x-forwarded-proto")?.trim();
    const host = request.headers.get("host")?.trim();

    // 1. Reverse proxy with a public non-tunnel domain
    if (
      forwardedHost &&
      !forwardedHost.includes("localhost") &&
      !forwardedHost.includes("127.0.0.1") &&
      !(isProduction && isTempTunnelOrLocalUrl(forwardedHost))
    ) {
      const proto = forwardedProto || "https";
      return `${proto}://${forwardedHost}`.replace(/\/+$/, "");
    }

    // 2. Host header with a public non-tunnel domain
    if (
      host &&
      !host.includes("localhost") &&
      !host.includes("127.0.0.1") &&
      !(isProduction && isTempTunnelOrLocalUrl(host))
    ) {
      const proto = forwardedProto || "https";
      return `${proto}://${host}`.replace(/\/+$/, "");
    }

    // 3. Local dev only
    if (!isProduction && host && (host.includes("localhost") || host.includes("127.0.0.1"))) {
      const proto = forwardedProto || (request.url.startsWith("https") ? "https" : "http");
      return `${proto}://${host}`.replace(/\/+$/, "");
    }
  }

  // 4. Default to configured APP_URL (falling back to https://tinat.et if ngrok/localhost in prod)
  const envAppUrl =
    process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || process.env.BASE_URL;
  if (envAppUrl) {
    return resolvePublicBaseUrl(envAppUrl);
  }

  return isProduction ? CANONICAL_SITE_URL : "http://localhost:3000";
}

export function getGoogleRedirectUri(request?: Request): string {
  const baseUrl = getBaseUrl(request);
  const redirectUri = `${baseUrl}/api/auth/callback/google`;
  console.log(`[Google Auth] Resolved redirect_uri: ${redirectUri}`);
  return redirectUri;
}
