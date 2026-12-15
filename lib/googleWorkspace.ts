import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const GOOGLE_DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_DRIVE_API = "https://www.googleapis.com/drive/v3";
export const GOOGLE_SHEETS_API = "https://sheets.googleapis.com/v4";

const ACCESS_TOKEN_REFRESH_MARGIN_MS = 60_000;
const MAX_TRANSIENT_RETRIES = 3;

export interface GoogleOAuthState {
  userId: string;
  projectId?: string;
  nonce: string;
  expiresAt: number;
}

interface GoogleWorkspaceTokens {
  encryptedRefreshToken: string;
  encryptedAccessToken: string;
  expiryDate: Date;
  scopes: string[];
}

export interface GoogleTokenStore {
  get(userId: string): Promise<GoogleWorkspaceTokens | null>;
  save(userId: string, tokens: GoogleWorkspaceTokens): Promise<void>;
  delete(userId: string): Promise<void>;
}

interface GoogleApiClientDependencies {
  store?: GoogleTokenStore;
  fetcher?: typeof fetch;
  now?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  encryptionKey?: Buffer;
}

export class GoogleIntegrationError extends Error {
  constructor(
    message: string,
    readonly code: "GOOGLE_RECONNECT_REQUIRED" | "GOOGLE_CONFIGURATION_ERROR" | "GOOGLE_API_ERROR",
    readonly statusCode: number
  ) {
    super(message);
    this.name = "GoogleIntegrationError";
  }
}

export function getGoogleOAuthConfiguration() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_INTEGRATION_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) {
    throw new GoogleIntegrationError(
      "Google Drive export is not configured on the server.",
      "GOOGLE_CONFIGURATION_ERROR",
      503
    );
  }

  let parsedRedirect: URL;
  try {
    parsedRedirect = new URL(redirectUri);
  } catch {
    throw new GoogleIntegrationError(
      "GOOGLE_INTEGRATION_REDIRECT_URI must be an absolute URL.",
      "GOOGLE_CONFIGURATION_ERROR",
      503
    );
  }
  const isLocalhost =
    parsedRedirect.hostname === "localhost" ||
    parsedRedirect.hostname === "127.0.0.1";
  if (
    parsedRedirect.pathname !== "/api/integrations/google/callback" ||
    (parsedRedirect.protocol !== "https:" &&
      !(isLocalhost && parsedRedirect.protocol === "http:")) ||
    parsedRedirect.search ||
    parsedRedirect.hash
  ) {
    throw new GoogleIntegrationError(
      "GOOGLE_INTEGRATION_REDIRECT_URI must use the Google integration callback path.",
      "GOOGLE_CONFIGURATION_ERROR",
      503
    );
  }

  getEncryptionKey();
  return { clientId, clientSecret, redirectUri };
}

function getEncryptionKey(): Buffer {
  const encodedKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  if (!encodedKey) {
    throw new GoogleIntegrationError(
      "Google token encryption is not configured.",
      "GOOGLE_CONFIGURATION_ERROR",
      503
    );
  }

  const key = Buffer.from(encodedKey, "base64");
  if (
    key.length !== 32 ||
    key.toString("base64").replace(/=+$/, "") !== encodedKey.trim().replace(/=+$/, "")
  ) {
    throw new GoogleIntegrationError(
      "GOOGLE_TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key.",
      "GOOGLE_CONFIGURATION_ERROR",
      503
    );
  }
  return key;
}

export function encryptGoogleToken(value: string, key = getEncryptionKey()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${ciphertext.toString("base64url")}`;
}

export function decryptGoogleToken(value: string, key = getEncryptionKey()): string {
  const [version, encodedIv, encodedTag, encodedCiphertext] = value.split(".");
  if (version !== "v1" || !encodedIv || !encodedTag || !encodedCiphertext) {
    throw new Error("Stored Google token has an invalid encrypted format.");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(encodedIv, "base64url"));
  decipher.setAuthTag(Buffer.from(encodedTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encodedCiphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function signGoogleOAuthState(state: GoogleOAuthState, secret: string): string {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function createGoogleOAuthState(
  userId: string,
  projectId: string | undefined,
  secret: string,
  now = Date.now()
): { state: string; nonce: string } {
  const nonce = randomBytes(32).toString("base64url");
  const payload: GoogleOAuthState = {
    userId,
    ...(projectId ? { projectId } : {}),
    nonce,
    expiresAt: now + 10 * 60 * 1000,
  };
  return { state: signGoogleOAuthState(payload, secret), nonce };
}

export function validateGoogleOAuthState(
  signedState: string,
  cookieNonce: string | undefined,
  activeUserId: string,
  secret: string,
  now = Date.now()
): GoogleOAuthState | null {
  const [encodedPayload, encodedSignature, ...extraParts] = signedState.split(".");
  if (!encodedPayload || !encodedSignature || extraParts.length > 0 || !cookieNonce) {
    return null;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  const provided = Buffer.from(encodedSignature);
  const expected = Buffer.from(expectedSignature);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<GoogleOAuthState>;
    if (
      typeof payload.userId !== "string" ||
      typeof payload.nonce !== "string" ||
      typeof payload.expiresAt !== "number" ||
      !Number.isFinite(payload.expiresAt) ||
      (payload.projectId !== undefined && typeof payload.projectId !== "string") ||
      payload.userId !== activeUserId ||
      payload.nonce !== cookieNonce ||
      payload.expiresAt <= now
    ) {
      return null;
    }
    return payload as GoogleOAuthState;
  } catch {
    return null;
  }
}

const prismaTokenStore: GoogleTokenStore = {
  async get(userId) {
    const connection = await prisma.googleWorkspaceConnection.findUnique({
      where: { userId },
      select: {
        encryptedRefreshToken: true,
        encryptedAccessToken: true,
        expiryDate: true,
        scopes: true,
      },
    });
    return connection;
  },
  async save(userId, tokens) {
    await prisma.googleWorkspaceConnection.upsert({
      where: { userId },
      create: { userId, ...tokens },
      update: tokens,
    });
  },
  async delete(userId) {
    await prisma.googleWorkspaceConnection.deleteMany({ where: { userId } });
  },
};

async function fetchWithTransientRetry(
  fetcher: typeof fetch,
  sleep: (milliseconds: number) => Promise<void>,
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> {
  for (let attempt = 0; ; attempt += 1) {
    const response = await fetcher(input, init);
    const isTransient = response.status === 429 || response.status >= 500;
    if (!isTransient || attempt >= MAX_TRANSIENT_RETRIES) return response;
    await sleep(Math.min(250 * 2 ** attempt, 2_000));
  }
}

export function createGoogleApiClient(
  userId: string,
  dependencies: GoogleApiClientDependencies = {}
) {
  const store = dependencies.store ?? prismaTokenStore;
  const fetcher = dependencies.fetcher ?? fetch;
  const now = dependencies.now ?? Date.now;
  const sleep =
    dependencies.sleep ??
    ((milliseconds: number) =>
      new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  const encryptionKey = dependencies.encryptionKey;

  async function refreshAccessToken(
    connection: GoogleWorkspaceTokens
  ): Promise<string> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      throw new GoogleIntegrationError(
        "Google Drive export is not configured on the server.",
        "GOOGLE_CONFIGURATION_ERROR",
        503
      );
    }

    const refreshToken = decryptGoogleToken(
      connection.encryptedRefreshToken,
      encryptionKey ?? getEncryptionKey()
    );
    const response = await fetchWithTransientRetry(
      fetcher,
      sleep,
      GOOGLE_TOKEN_ENDPOINT,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
      }
    );
    const tokenData = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      refresh_token?: string;
      error?: string;
    };

    if (tokenData.error === "invalid_grant") {
      await store.delete(userId);
      throw new GoogleIntegrationError(
        "Your Google connection expired or was revoked. Please reconnect Google Drive.",
        "GOOGLE_RECONNECT_REQUIRED",
        401
      );
    }
    if (!response.ok || !tokenData.access_token || !tokenData.expires_in) {
      throw new GoogleIntegrationError(
        "Google could not refresh the connected account. Please try again.",
        "GOOGLE_API_ERROR",
        response.status || 502
      );
    }

    const accessToken = tokenData.access_token;
    await store.save(userId, {
      encryptedRefreshToken: tokenData.refresh_token
        ? encryptGoogleToken(tokenData.refresh_token, encryptionKey ?? getEncryptionKey())
        : connection.encryptedRefreshToken,
      encryptedAccessToken: encryptGoogleToken(accessToken, encryptionKey ?? getEncryptionKey()),
      expiryDate: new Date(now() + tokenData.expires_in * 1000),
      scopes: connection.scopes,
    });
    return accessToken;
  }

  async function getAccessToken(forceRefresh = false): Promise<string> {
    const connection = await store.get(userId);
    if (!connection) {
      throw new GoogleIntegrationError(
        "Connect Google Drive to export this dataset.",
        "GOOGLE_RECONNECT_REQUIRED",
        401
      );
    }

    if (
      !forceRefresh &&
      connection.expiryDate.getTime() > now() + ACCESS_TOKEN_REFRESH_MARGIN_MS
    ) {
      return decryptGoogleToken(
        connection.encryptedAccessToken,
        encryptionKey ?? getEncryptionKey()
      );
    }
    return refreshAccessToken(connection);
  }

  async function request(input: RequestInfo | URL, init: RequestInit = {}) {
    let forceRefresh = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const accessToken = await getAccessToken(forceRefresh);
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      const response = await fetchWithTransientRetry(fetcher, sleep, input, {
        ...init,
        headers,
      });
      if (response.status !== 401 || forceRefresh) return response;
      forceRefresh = true;
    }
    throw new GoogleIntegrationError(
      "Google authorization failed. Please reconnect your account.",
      "GOOGLE_RECONNECT_REQUIRED",
      401
    );
  }

  return { getAccessToken, request };
}

export async function ensureProjectDriveFolder(
  currentFolderId: string | null,
  createFolder: () => Promise<string>,
  saveFolderId: (folderId: string) => Promise<void>
): Promise<string> {
  if (currentFolderId) return currentFolderId;
  const folderId = await createFolder();
  await saveFolderId(folderId);
  return folderId;
}

export async function prepareGoogleSpreadsheet(
  client: Pick<ReturnType<typeof createGoogleApiClient>, "request">,
  spreadsheetId: string,
  rowCount: number,
  columnCount: number
): Promise<void> {
  if (rowCount * columnCount > 10_000_000) {
    throw new GoogleIntegrationError(
      "This dataset exceeds Google Sheets' 10-million-cell limit.",
      "GOOGLE_API_ERROR",
      413
    );
  }

  const metadataResponse = await client.request(
    `${GOOGLE_SHEETS_API}/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,gridProperties)`,
    { method: "GET" }
  );
  const metadata = (await metadataResponse.json().catch(() => ({}))) as {
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  };
  const firstSheet = metadata.sheets?.[0]?.properties;
  if (!metadataResponse.ok || typeof firstSheet?.sheetId !== "number") {
    throw new GoogleIntegrationError(
      "Google Sheets could not prepare the new spreadsheet.",
      "GOOGLE_API_ERROR",
      metadataResponse.status
    );
  }

  const gridProperties = firstSheet.gridProperties || {};
  const updateResponse = await client.request(
    `${GOOGLE_SHEETS_API}/spreadsheets/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [
          {
            updateSheetProperties: {
              properties: {
                sheetId: firstSheet.sheetId,
                title: "Tinat Dataset",
                gridProperties: {
                  rowCount: Math.max(rowCount, gridProperties.rowCount || 0),
                  columnCount: Math.max(columnCount, gridProperties.columnCount || 0),
                },
              },
              fields: "title,gridProperties.rowCount,gridProperties.columnCount",
            },
          },
        ],
      }),
    }
  );
  if (!updateResponse.ok) {
    throw new GoogleIntegrationError(
      "Google Sheets could not prepare the new spreadsheet.",
      "GOOGLE_API_ERROR",
      updateResponse.status
    );
  }
}

export async function writeGoogleSheetRows(
  client: Pick<ReturnType<typeof createGoogleApiClient>, "request">,
  spreadsheetId: string,
  rows: string[][]
): Promise<void> {
  const rowsPerRequest = 500;
  for (let offset = 0; offset < rows.length; offset += rowsPerRequest) {
    const startRow = offset + 1;
    const response = await client.request(
      `${GOOGLE_SHEETS_API}/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/A${startRow}?valueInputOption=RAW`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          range: `A${startRow}`,
          majorDimension: "ROWS",
          values: rows.slice(offset, offset + rowsPerRequest),
        }),
      }
    );
    if (!response.ok) {
      throw new GoogleIntegrationError(
        "Google Sheets could not write the exported dataset.",
        "GOOGLE_API_ERROR",
        response.status
      );
    }
  }
}
