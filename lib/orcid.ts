export const ORCID_AUTHENTICATE_SCOPE = "/authenticate";

export interface OrcidConfiguration {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  baseUrl: string;
}

function isValidCallbackUri(value: string, pathname: string): boolean {
  try {
    const url = new URL(value);
    const localHttp =
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.protocol === "http:";
    return (
      url.pathname === pathname &&
      (url.protocol === "https:" || localHttp) &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function getOrcidConfiguration(): OrcidConfiguration {
  const clientId = process.env.ORCID_CLIENT_ID;
  const clientSecret = process.env.ORCID_CLIENT_SECRET;
  const redirectUri = process.env.ORCID_REDIRECT_URI;
  const environment = process.env.ORCID_ENVIRONMENT;
  if (
    !clientId ||
    !clientSecret ||
    !redirectUri ||
    (environment !== "sandbox" && environment !== "production")
  ) {
    throw new Error(
      "ORCID client credentials, redirect URI, and ORCID_ENVIRONMENT are required."
    );
  }
  if (!isValidCallbackUri(redirectUri, "/api/integrations/orcid/callback")) {
    throw new Error(
      "ORCID_REDIRECT_URI must be an HTTPS integration callback URI (HTTP localhost is allowed for development)."
    );
  }
  return {
    clientId,
    clientSecret,
    redirectUri,
    baseUrl:
      environment === "sandbox"
        ? "https://sandbox.orcid.org"
        : "https://orcid.org",
  };
}

export function normalizeOrcidId(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(
    /^(?:https:\/\/orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dX])$/i
  );
  if (!match) return null;

  const digits = match[1].replace(/-/g, "").toUpperCase();
  let total = 0;
  for (const digit of digits.slice(0, 15)) {
    total = (total + Number(digit)) * 2;
  }
  const remainder = total % 11;
  const checkDigit = (12 - remainder) % 11;
  const expected = checkDigit === 10 ? "X" : String(checkDigit);
  if (digits[15] !== expected) return null;
  return match[1].toUpperCase();
}
