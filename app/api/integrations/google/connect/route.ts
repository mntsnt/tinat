import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { authorizeProjectAccess } from "@/lib/projects/auth";
import { CANONICAL_SITE_URL } from "@/lib/siteUrl";
import {
  createGoogleOAuthState,
  getGoogleOAuthConfiguration,
  GOOGLE_AUTHORIZATION_ENDPOINT,
  GOOGLE_DRIVE_FILE_SCOPE,
} from "@/lib/googleWorkspace";

const STATE_COOKIE = "tinat_google_integration_state";
const STATE_COOKIE_PATH = "/api/integrations/google/callback";

function projectRedirect(request: NextRequest, projectId: string | null, status: string) {
  const path = projectId
    ? `/projects/${encodeURIComponent(projectId)}`
    : "/researcher/settings";
  const destination = new URL(path, CANONICAL_SITE_URL);
  destination.searchParams.set("googleIntegration", status);
  return NextResponse.redirect(destination);
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const projectId = request.nextUrl.searchParams.get("projectId");
  if (projectId) {
    const projectAccess = await authorizeProjectAccess(projectId, request);
    if (!projectAccess.auth || !projectAccess.auth.canAccessHealthData) {
      return projectRedirect(request, projectId, "permission-denied");
    }
  }

  try {
    const config = getGoogleOAuthConfiguration();
    const secret = process.env.AUTH_SECRET;
    if (!secret) throw new Error("AUTH_SECRET is not configured.");

    const { state, nonce } = createGoogleOAuthState(
      auth.user.id,
      projectId || undefined,
      secret
    );
    const authorizationUrl = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
    authorizationUrl.searchParams.set("client_id", config.clientId);
    authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
    authorizationUrl.searchParams.set("response_type", "code");
    authorizationUrl.searchParams.set("scope", GOOGLE_DRIVE_FILE_SCOPE);
    authorizationUrl.searchParams.set("access_type", "offline");
    authorizationUrl.searchParams.set("include_granted_scopes", "true");
    authorizationUrl.searchParams.set("prompt", "consent");
    authorizationUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(authorizationUrl);
    response.cookies.set(STATE_COOKIE, nonce, {
      httpOnly: true,
      secure: config.redirectUri.startsWith("https://"),
      sameSite: "lax",
      maxAge: 10 * 60,
      path: STATE_COOKIE_PATH,
    });
    return response;
  } catch (error) {
    console.error(
      "Google Drive connection could not be started:",
      error instanceof Error ? error.message : "Unknown configuration error"
    );
    return projectRedirect(request, projectId, "configuration-error");
  }
}
