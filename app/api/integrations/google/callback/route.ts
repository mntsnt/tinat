import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";
import {
  encryptGoogleToken,
  getGoogleOAuthConfiguration,
  GOOGLE_DRIVE_FILE_SCOPE,
  GOOGLE_TOKEN_ENDPOINT,
  validateGoogleOAuthState,
} from "@/lib/googleWorkspace";

const STATE_COOKIE = "tinat_google_integration_state";
const STATE_COOKIE_PATH = "/api/integrations/google/callback";

function redirectWithStatus(
  request: NextRequest,
  projectId: string | undefined,
  status: string
) {
  const path = projectId
    ? `/projects/${encodeURIComponent(projectId)}`
    : "/researcher/settings";
  const destination = new URL(path, CANONICAL_SITE_URL);
  destination.searchParams.set("googleIntegration", status);
  const response = NextResponse.redirect(destination);
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    maxAge: 0,
    path: STATE_COOKIE_PATH,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const secret = process.env.AUTH_SECRET;
  const rawState = request.nextUrl.searchParams.get("state") || "";
  const auth = await requireUser(request);
  if (!auth.ok) {
    const response = NextResponse.redirect(
      new URL("/login", CANONICAL_SITE_URL)
    );
    response.cookies.set(STATE_COOKIE, "", {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      maxAge: 0,
      path: STATE_COOKIE_PATH,
    });
    return response;
  }

  if (!secret) return redirectWithStatus(request, undefined, "configuration-error");
  const state = validateGoogleOAuthState(
    rawState,
    request.cookies.get(STATE_COOKIE)?.value,
    auth.user.id,
    secret
  );
  if (!state) return redirectWithStatus(request, undefined, "state-error");

  if (request.nextUrl.searchParams.has("error")) {
    return redirectWithStatus(request, state.projectId, "cancelled");
  }

  const code = request.nextUrl.searchParams.get("code");
  if (!code) return redirectWithStatus(request, state.projectId, "authorization-error");

  try {
    const config = getGoogleOAuthConfiguration();
    const tokenResponse = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: config.redirectUri,
      }),
    });
    const tokenData = (await tokenResponse.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    if (
      !tokenResponse.ok ||
      !tokenData.access_token ||
      typeof tokenData.expires_in !== "number"
    ) {
      return redirectWithStatus(request, state.projectId, "authorization-error");
    }

    const existing = await prisma.googleWorkspaceConnection.findUnique({
      where: { userId: auth.user.id },
      select: {
        encryptedRefreshToken: true,
        scopes: true,
      },
    });
    const scopes = [
      ...new Set([
        ...(existing?.scopes || []),
        GOOGLE_DRIVE_FILE_SCOPE,
        ...(tokenData.scope?.split(/\s+/).filter(Boolean) || []),
      ]),
    ];
    const encryptedRefreshToken = tokenData.refresh_token
      ? encryptGoogleToken(tokenData.refresh_token)
      : existing?.encryptedRefreshToken;

    if (
      !encryptedRefreshToken ||
      !scopes.includes(GOOGLE_DRIVE_FILE_SCOPE)
    ) {
      return redirectWithStatus(request, state.projectId, "authorization-error");
    }

    await prisma.googleWorkspaceConnection.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        encryptedRefreshToken,
        encryptedAccessToken: encryptGoogleToken(tokenData.access_token),
        expiryDate: new Date(Date.now() + tokenData.expires_in * 1000),
        scopes,
      },
      update: {
        encryptedRefreshToken,
        encryptedAccessToken: encryptGoogleToken(tokenData.access_token),
        expiryDate: new Date(Date.now() + tokenData.expires_in * 1000),
        scopes,
      },
    });

    return redirectWithStatus(request, state.projectId, "connected");
  } catch {
    console.error("Google OAuth callback could not save the connection.");
    return redirectWithStatus(request, state.projectId, "configuration-error");
  }
}
