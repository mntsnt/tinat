import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import {
  createIntegrationOAuthState,
  encryptIntegrationSecret,
  validateIntegrationEncryptionKey,
} from "@/lib/integrationSecurity";
import {
  createZoteroOAuth1Parameters,
  getZoteroConfiguration,
} from "@/lib/zotero";
import { prisma } from "@/lib/prisma";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";

const REQUEST_TOKEN_ENDPOINT = "https://www.zotero.org/oauth/request";
const AUTHORIZATION_ENDPOINT = "https://www.zotero.org/oauth/authorize";
const STATE_COOKIE = "tinat_zotero_oauth_state";
const NONCE_COOKIE = "tinat_zotero_oauth_nonce";
const CALLBACK_PATH = "/api/integrations/zotero/callback";

export async function GET(request: NextRequest) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    const config = getZoteroConfiguration();
    validateIntegrationEncryptionKey();
    const stateSecret = process.env.AUTH_SECRET;
    if (!stateSecret) throw new Error("AUTH_SECRET is not configured.");

    const requestTokenResponse = await fetch(REQUEST_TOKEN_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams(
        createZoteroOAuth1Parameters({
          url: REQUEST_TOKEN_ENDPOINT,
          method: "POST",
          consumerKey: config.clientKey,
          consumerSecret: config.clientSecret,
          oauthParameters: { oauth_callback: config.redirectUri },
        })
      ),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const requestTokenData = new URLSearchParams(
      await requestTokenResponse.text()
    );
    const requestToken = requestTokenData.get("oauth_token");
    const tokenSecret = requestTokenData.get("oauth_token_secret");
    if (
      !requestTokenResponse.ok ||
      requestTokenData.get("oauth_callback_confirmed") !== "true" ||
      !requestToken ||
      !tokenSecret
    ) {
      throw new Error("Zotero did not issue a temporary authorization token.");
    }

    const { state, nonce } = createIntegrationOAuthState(
      "zotero",
      auth.user.id,
      stateSecret
    );
    await prisma.zoteroOAuthRequest.upsert({
      where: { userId: auth.user.id },
      create: {
        userId: auth.user.id,
        oauthToken: requestToken,
        encryptedTokenSecret: encryptIntegrationSecret(tokenSecret),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      update: {
        oauthToken: requestToken,
        encryptedTokenSecret: encryptIntegrationSecret(tokenSecret),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const authorizationUrl = new URL(AUTHORIZATION_ENDPOINT);
    authorizationUrl.searchParams.set("oauth_token", requestToken);
    authorizationUrl.searchParams.set("name", "Tinat Research Ecosystem");
    authorizationUrl.searchParams.set("library_access", "1");
    authorizationUrl.searchParams.set("notes_access", "0");
    authorizationUrl.searchParams.set("write_access", "0");
    authorizationUrl.searchParams.set("all_groups", "none");

    const response = NextResponse.redirect(authorizationUrl);
    const cookieOptions = {
      httpOnly: true,
      secure: config.redirectUri.startsWith("https://"),
      sameSite: "lax" as const,
      maxAge: 10 * 60,
      path: CALLBACK_PATH,
    };
    response.cookies.set(STATE_COOKIE, state, cookieOptions);
    response.cookies.set(NONCE_COOKIE, nonce, cookieOptions);
    return response;
  } catch (error) {
    console.error(
      "Zotero connection could not be started:",
      error instanceof Error ? error.message : "Unknown configuration error"
    );
    const destination = new URL("/researcher/settings", CANONICAL_SITE_URL);
    destination.searchParams.set("zoteroIntegration", "configuration-error");
    return NextResponse.redirect(destination);
  }
}
