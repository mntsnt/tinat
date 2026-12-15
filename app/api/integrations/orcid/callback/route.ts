import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";
import { validateIntegrationOAuthState } from "@/lib/integrationSecurity";
import {
  getOrcidConfiguration,
  normalizeOrcidId,
  ORCID_AUTHENTICATE_SCOPE,
} from "@/lib/orcid";

const STATE_COOKIE = "tinat_orcid_oauth_state";
const NONCE_COOKIE = "tinat_orcid_oauth_nonce";
const CALLBACK_PATH = "/api/integrations/orcid/callback";

function redirectWithStatus(request: NextRequest, status: string) {
  const destination = new URL("/researcher/settings", CANONICAL_SITE_URL);
  destination.searchParams.set("orcidIntegration", status);
  const response = NextResponse.redirect(destination);
  const cookieOptions = {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax" as const,
    maxAge: 0,
    path: CALLBACK_PATH,
  };
  response.cookies.set(STATE_COOKIE, "", cookieOptions);
  response.cookies.set(NONCE_COOKIE, "", cookieOptions);
  return response;
}

export async function GET(request: NextRequest) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) {
    const destination = new URL("/login", CANONICAL_SITE_URL);
    const response = NextResponse.redirect(destination);
    const cookieOptions = {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax" as const,
      maxAge: 0,
      path: CALLBACK_PATH,
    };
    response.cookies.set(STATE_COOKIE, "", cookieOptions);
    response.cookies.set(NONCE_COOKIE, "", cookieOptions);
    return response;
  }

  const secret = process.env.AUTH_SECRET;
  const state = request.nextUrl.searchParams.get("state") || "";
  const validState =
    Boolean(secret) &&
    validateIntegrationOAuthState(
      state,
      request.cookies.get(NONCE_COOKIE)?.value,
      "orcid",
      auth.user.id,
      secret || ""
    ) &&
    state === request.cookies.get(STATE_COOKIE)?.value;
  if (!validState) return redirectWithStatus(request, "state-error");
  if (request.nextUrl.searchParams.has("error")) {
    return redirectWithStatus(request, "cancelled");
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return redirectWithStatus(request, "authorization-error");

  try {
    const config = getOrcidConfiguration();
    const tokenResponse = await fetch(`${config.baseUrl}/oauth/token`, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const tokenData: unknown = await tokenResponse.json().catch(() => null);
    const data =
      typeof tokenData === "object" && tokenData !== null
        ? (tokenData as Record<string, unknown>)
        : {};
    const orcidId = normalizeOrcidId(data.orcid);
    const grantedScopes =
      typeof data.scope === "string" ? data.scope.split(/\s+/) : [];
    if (
      !tokenResponse.ok ||
      typeof data.access_token !== "string" ||
      !orcidId ||
      !grantedScopes.includes(ORCID_AUTHENTICATE_SCOPE)
    ) {
      return redirectWithStatus(request, "authorization-error");
    }

    await prisma.orcidConnection.upsert({
      where: { userId: auth.user.id },
      create: { userId: auth.user.id, orcidId },
      update: { orcidId },
    });
    return redirectWithStatus(request, "connected");
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return redirectWithStatus(request, "already-linked");
    }
    console.error(
      "ORCID callback could not save the connection:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return redirectWithStatus(request, "connection-error");
  }
}
