import { createHmac, randomBytes } from "node:crypto";

export interface ZoteroConfiguration {
  clientKey: string;
  clientSecret: string;
  redirectUri: string;
}

interface OAuth1HeaderOptions {
  url: string;
  method: string;
  consumerKey: string;
  consumerSecret: string;
  token?: string;
  tokenSecret?: string;
  oauthParameters?: Record<string, string>;
  nonce?: string;
  timestamp?: string;
}

function isValidCallbackUri(value: string): boolean {
  try {
    const url = new URL(value);
    const localHttp =
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.protocol === "http:";
    return (
      url.pathname === "/api/integrations/zotero/callback" &&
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

export function getZoteroConfiguration(): ZoteroConfiguration {
  const clientKey = process.env.ZOTERO_CLIENT_KEY;
  const clientSecret = process.env.ZOTERO_CLIENT_SECRET;
  const redirectUri = process.env.ZOTERO_REDIRECT_URI;
  if (!clientKey || !clientSecret || !redirectUri) {
    throw new Error(
      "ZOTERO_CLIENT_KEY, ZOTERO_CLIENT_SECRET, and ZOTERO_REDIRECT_URI are required."
    );
  }
  if (!isValidCallbackUri(redirectUri)) {
    throw new Error(
      "ZOTERO_REDIRECT_URI must be an HTTPS integration callback URI (HTTP localhost is allowed for development)."
    );
  }
  return { clientKey, clientSecret, redirectUri };
}

export interface ZoteroReferenceItem {
  key: string;
  itemType: string;
  title: string;
  creators: string[];
  date: string | null;
  publicationTitle: string | null;
  doi: string | null;
  url: string | null;
}

function oauthEncode(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (character) =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function compareEncodedPairs(
  left: [string, string],
  right: [string, string]
): number {
  if (left[0] !== right[0]) return left[0] < right[0] ? -1 : 1;
  if (left[1] !== right[1]) return left[1] < right[1] ? -1 : 1;
  return 0;
}

export function createZoteroOAuth1Parameters(
  options: OAuth1HeaderOptions
): Record<string, string> {
  const requestUrl = new URL(options.url);
  const oauthParameters: Record<string, string> = {
    oauth_consumer_key: options.consumerKey,
    oauth_nonce: options.nonce ?? randomBytes(18).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp:
      options.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_version: "1.0",
    ...(options.token ? { oauth_token: options.token } : {}),
    ...options.oauthParameters,
  };

  const encodedPairs: Array<[string, string]> = [];
  requestUrl.searchParams.forEach((value, key) => {
    encodedPairs.push([oauthEncode(key), oauthEncode(value)]);
  });
  Object.entries(oauthParameters).forEach(([key, value]) => {
    encodedPairs.push([oauthEncode(key), oauthEncode(value)]);
  });
  encodedPairs.sort(compareEncodedPairs);

  const normalizedParameters = encodedPairs
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const normalizedUrl = `${requestUrl.protocol}//${requestUrl.host}${requestUrl.pathname}`;
  const signatureBase = [
    options.method.toUpperCase(),
    oauthEncode(normalizedUrl),
    oauthEncode(normalizedParameters),
  ].join("&");
  const signingKey = `${oauthEncode(options.consumerSecret)}&${oauthEncode(
    options.tokenSecret ?? ""
  )}`;
  const signature = createHmac("sha1", signingKey)
    .update(signatureBase)
    .digest("base64");
  return { ...oauthParameters, oauth_signature: signature };
}

export function createZoteroOAuth1AuthorizationHeader(
  options: OAuth1HeaderOptions
): string {
  return `OAuth ${Object.entries(createZoteroOAuth1Parameters(options))
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${oauthEncode(key)}="${oauthEncode(value)}"`)
    .join(", ")}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function safeWebUrl(value: unknown): string | null {
  const candidate = boundedString(value, 2000);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function normalizeCreators(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .map((creator) => {
      const corporateName = boundedString(creator.name, 250);
      if (corporateName) return corporateName;
      const firstName = boundedString(creator.firstName, 125);
      const lastName = boundedString(creator.lastName, 125);
      return [firstName, lastName].filter(Boolean).join(" ") || null;
    })
    .filter((creator): creator is string => creator !== null)
    .slice(0, 100);
}

export function normalizeZoteroItem(value: unknown): ZoteroReferenceItem | null {
  if (!isRecord(value)) return null;
  const data = isRecord(value.data) ? value.data : value;
  const key =
    boundedString(value.key ?? data.key, 8)?.toUpperCase() ?? "";
  const itemType = boundedString(data.itemType, 100) ?? "";
  const title = boundedString(data.title, 1000) ?? "";
  if (
    !/^[A-Z0-9]{8}$/.test(key) ||
    !itemType ||
    itemType === "note" ||
    itemType === "attachment" ||
    !title
  ) {
    return null;
  }

  return {
    key,
    itemType,
    title,
    creators: normalizeCreators(data.creators),
    date: boundedString(data.date, 100),
    publicationTitle: boundedString(data.publicationTitle, 500),
    doi: boundedString(data.DOI, 300),
    url: safeWebUrl(data.url),
  };
}
