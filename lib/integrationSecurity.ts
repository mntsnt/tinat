import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type IntegrationProvider = "orcid" | "zotero";

const PRODUCTION_INTEGRATION_ORIGIN = "https://tinat.et";

interface IntegrationOAuthState {
  provider: IntegrationProvider;
  userId: string;
  nonce: string;
  expiresAt: number;
}

export function isValidIntegrationCallbackUri(
  value: string,
  pathname: string,
  environment = process.env.NODE_ENV
): boolean {
  try {
    const url = new URL(value);
    const isLocalHttp =
      environment !== "production" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      url.protocol === "http:";
    const hasAllowedOrigin =
      environment === "production"
        ? url.origin === PRODUCTION_INTEGRATION_ORIGIN
        : url.protocol === "https:" || isLocalHttp;

    return (
      url.pathname === pathname &&
      hasAllowedOrigin &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function createIntegrationOAuthState(
  provider: IntegrationProvider,
  userId: string,
  secret: string,
  now = Date.now()
): { state: string; nonce: string } {
  const nonce = randomBytes(32).toString("base64url");
  const payload: IntegrationOAuthState = {
    provider,
    userId,
    nonce,
    expiresAt: now + 10 * 60 * 1000,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  return { state: `${encodedPayload}.${signature}`, nonce };
}

export function validateIntegrationOAuthState(
  signedState: string,
  cookieNonce: string | undefined,
  provider: IntegrationProvider,
  userId: string,
  secret: string,
  now = Date.now()
): boolean {
  const [encodedPayload, providedSignature, ...extraParts] = signedState.split(".");
  if (!encodedPayload || !providedSignature || extraParts.length > 0 || !cookieNonce) {
    return false;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  const provided = Buffer.from(providedSignature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return false;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<IntegrationOAuthState>;
    const nonceMatches =
      typeof payload.nonce === "string" &&
      Buffer.byteLength(payload.nonce) === Buffer.byteLength(cookieNonce) &&
      timingSafeEqual(Buffer.from(payload.nonce), Buffer.from(cookieNonce));
    return (
      payload.provider === provider &&
      payload.userId === userId &&
      typeof payload.expiresAt === "number" &&
      Number.isFinite(payload.expiresAt) &&
      payload.expiresAt > now &&
      nonceMatches
    );
  } catch {
    return false;
  }
}

function getIntegrationEncryptionKey(): Buffer {
  const encodedKey = process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY;
  if (!encodedKey) {
    throw new Error("INTEGRATION_TOKEN_ENCRYPTION_KEY is not configured.");
  }
  const key = Buffer.from(encodedKey, "base64");
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !==
      encodedKey.trim().replace(/=+$/, "")
  ) {
    throw new Error(
      "INTEGRATION_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key."
    );
  }
  return key;
}

export function validateIntegrationEncryptionKey(): void {
  getIntegrationEncryptionKey();
}

export function encryptIntegrationSecret(
  value: string,
  key = getIntegrationEncryptionKey()
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptIntegrationSecret(
  value: string,
  key = getIntegrationEncryptionKey()
): string {
  const [version, encodedIv, encodedTag, encodedCiphertext] = value.split(".");
  if (!encodedIv || !encodedTag || !encodedCiphertext || version !== "v1") {
    throw new Error("Stored integration secret has an invalid encrypted format.");
  }

  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(encodedIv, "base64url")
  );
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
