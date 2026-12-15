import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { createIntegrationOAuthState } from "@/lib/integrationSecurity";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";
import {
  getOrcidConfiguration,
  ORCID_AUTHENTICATE_SCOPE,
} from "@/lib/orcid";

const STATE_COOKIE = "tinat_orcid_oauth_state";
const NONCE_COOKIE = "tinat_orcid_oauth_nonce";
const CALLBACK_PATH = "/api/integrations/orcid/callback";

export async function GET(request: NextRequest) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    const config = getOrcidConfiguration();
    const secret = process.env.AUTH_SECRET;
    if (!secret) throw new Error("AUTH_SECRET is not configured.");

    const { state, nonce } = createIntegrationOAuthState(
      "orcid",
      auth.user.id,
      secret
    );
    const authorizationUrl = new URL(`${config.baseUrl}/oauth/authorize`);
    authorizationUrl.searchParams.set("client_id", config.clientId);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("scope", ORCID_AUTHENTICATE_SCOPE);
    authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
    authorizationUrl.searchParams.set("state", state);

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
      "ORCID connection could not be started:",
      error instanceof Error ? error.message : "Unknown configuration error"
    );
    const destination = new URL("/researcher/settings", CANONICAL_SITE_URL);
    destination.searchParams.set("orcidIntegration", "configuration-error");
    return NextResponse.redirect(destination);
  }
}
