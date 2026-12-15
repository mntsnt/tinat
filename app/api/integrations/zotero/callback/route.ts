import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
  validateIntegrationOAuthState,
} from "@/lib/integrationSecurity";
import {
  createZoteroOAuth1Parameters,
  getZoteroConfiguration,
} from "@/lib/zotero";

const ACCESS_TOKEN_ENDPOINT = "https://www.zotero.org/oauth/access";
const STATE_COOKIE = "tinat_zotero_oauth_state";
const NONCE_COOKIE = "tinat_zotero_oauth_nonce";
const CALLBACK_PATH = "/api/integrations/zotero/callback";

function redirectWithStatus(request: NextRequest, status: string) {
  const destination = new URL("/researcher/settings", CANONICAL_SITE_URL);
  destination.searchParams.set("zoteroIntegration", status);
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
    const response = NextResponse.redirect(
      new URL("/login", CANONICAL_SITE_URL)
    );
    response.cookies.set(STATE_COOKIE, "", {
      path: CALLBACK_PATH,
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
    response.cookies.set(NONCE_COOKIE, "", {
      path: CALLBACK_PATH,
      maxAge: 0,
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
    return response;
  }

  const stateSecret = process.env.AUTH_SECRET;
  const signedState = request.cookies.get(STATE_COOKIE)?.value || "";
  const validState =
    Boolean(stateSecret) &&
    validateIntegrationOAuthState(
      signedState,
      request.cookies.get(NONCE_COOKIE)?.value,
      "zotero",
      auth.user.id,
      stateSecret || ""
    );
  if (!validState) return redirectWithStatus(request, "state-error");

  const denied = request.nextUrl.searchParams.get("denied");
  if (denied) {
    await prisma.zoteroOAuthRequest.deleteMany({
      where: { userId: auth.user.id },
    });
    return redirectWithStatus(request, "cancelled");
  }

  const requestToken = request.nextUrl.searchParams.get("oauth_token");
  const verifier = request.nextUrl.searchParams.get("oauth_verifier");
  if (!requestToken || !verifier) {
    return redirectWithStatus(request, "authorization-error");
  }

  try {
    const pending = await prisma.zoteroOAuthRequest.findUnique({
      where: { userId: auth.user.id },
      select: {
        oauthToken: true,
        encryptedTokenSecret: true,
        expiresAt: true,
      },
    });
    if (
      !pending ||
      pending.oauthToken !== requestToken ||
      pending.expiresAt.getTime() <= Date.now()
    ) {
      await prisma.zoteroOAuthRequest.deleteMany({
        where: { userId: auth.user.id },
      });
      return redirectWithStatus(request, "state-error");
    }

    const config = getZoteroConfiguration();
    const accessResponse = await fetch(ACCESS_TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(
        createZoteroOAuth1Parameters({
          url: ACCESS_TOKEN_ENDPOINT,
          method: "POST",
          consumerKey: config.clientKey,
          consumerSecret: config.clientSecret,
          token: pending.oauthToken,
          tokenSecret: decryptIntegrationSecret(pending.encryptedTokenSecret),
          oauthParameters: { oauth_verifier: verifier },
        })
      ),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const accessData = new URLSearchParams(await accessResponse.text());
    const apiKey = accessData.get("oauth_token_secret");
    const zoteroUserId = accessData.get("userID");
    if (
      !accessResponse.ok ||
      !accessData.get("oauth_token") ||
      !apiKey ||
      !zoteroUserId ||
      !/^\d+$/.test(zoteroUserId)
    ) {
      return redirectWithStatus(request, "authorization-error");
    }

    await prisma.$transaction(async (transaction) => {
      await transaction.zoteroConnection.upsert({
        where: { userId: auth.user.id },
        create: {
          userId: auth.user.id,
          zoteroUserId,
          encryptedApiKey: encryptIntegrationSecret(apiKey),
        },
        update: {
          zoteroUserId,
          encryptedApiKey: encryptIntegrationSecret(apiKey),
        },
      });
      await transaction.zoteroOAuthRequest.deleteMany({
        where: { userId: auth.user.id },
      });
    });
    return redirectWithStatus(request, "connected");
  } catch (error) {
    console.error(
      "Zotero callback could not save the connection:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return redirectWithStatus(request, "connection-error");
  }
}
