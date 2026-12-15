import { prisma } from "@/lib/prisma";
import { decryptIntegrationSecret } from "@/lib/integrationSecurity";
import { normalizeZoteroItem, type ZoteroReferenceItem } from "@/lib/zotero";

const ZOTERO_API_BASE_URL = "https://api.zotero.org";

export class ZoteroIntegrationError extends Error {
  constructor(
    message: string,
    readonly code: "ZOTERO_RECONNECT_REQUIRED" | "ZOTERO_API_ERROR",
    readonly statusCode: number
  ) {
    super(message);
    this.name = "ZoteroIntegrationError";
  }
}

export async function revokeZoteroConnection(userId: string): Promise<void> {
  const connection = await prisma.zoteroConnection.findUnique({
    where: { userId },
    select: { encryptedApiKey: true },
  });
  if (!connection) return;

  let response: Response;
  try {
    const apiKey = decryptIntegrationSecret(connection.encryptedApiKey);
    response = await fetch(
      `${ZOTERO_API_BASE_URL}/keys/${encodeURIComponent(apiKey)}`,
      {
        method: "DELETE",
        headers: {
          "Zotero-API-Key": apiKey,
          "Zotero-API-Version": "3",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      }
    );
  } catch {
    throw new ZoteroIntegrationError(
      "Could not revoke the Zotero key. The connection is still saved; try again.",
      "ZOTERO_API_ERROR",
      502
    );
  }
  if (!response.ok && response.status !== 404) {
    throw new ZoteroIntegrationError(
      "Zotero did not revoke the API key. The connection is still saved; try again.",
      "ZOTERO_API_ERROR",
      502
    );
  }

  await prisma.$transaction([
    prisma.zoteroConnection.deleteMany({ where: { userId } }),
    prisma.zoteroOAuthRequest.deleteMany({ where: { userId } }),
  ]);
}

export async function fetchZoteroItems(
  userId: string,
  itemKeys?: string[]
): Promise<{ zoteroUserId: string; items: ZoteroReferenceItem[] }> {
  const connection = await prisma.zoteroConnection.findUnique({
    where: { userId },
    select: { zoteroUserId: true, encryptedApiKey: true },
  });
  if (!connection) {
    throw new ZoteroIntegrationError(
      "Connect Zotero before importing references.",
      "ZOTERO_RECONNECT_REQUIRED",
      401
    );
  }

  const endpoint = new URL(
    `/users/${encodeURIComponent(connection.zoteroUserId)}/items${itemKeys ? "" : "/top"}`,
    ZOTERO_API_BASE_URL
  );
  endpoint.searchParams.set("format", "json");
  if (itemKeys) {
    endpoint.searchParams.set("itemKey", itemKeys.join(","));
  } else {
    endpoint.searchParams.set("limit", "100");
    endpoint.searchParams.set("sort", "dateAdded");
    endpoint.searchParams.set("direction", "desc");
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      headers: {
        Accept: "application/json",
        "Zotero-API-Key": decryptIntegrationSecret(connection.encryptedApiKey),
        "Zotero-API-Version": "3",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new ZoteroIntegrationError(
      timedOut
        ? "Zotero took too long to respond. Please try again."
        : "Could not reach Zotero. Please try again.",
      "ZOTERO_API_ERROR",
      timedOut ? 504 : 502
    );
  }
  if (response.status === 401 || response.status === 403) {
    await prisma.zoteroConnection.deleteMany({ where: { userId } });
    throw new ZoteroIntegrationError(
      "Your Zotero connection is no longer authorized. Please reconnect Zotero.",
      "ZOTERO_RECONNECT_REQUIRED",
      401
    );
  }
  if (!response.ok) {
    throw new ZoteroIntegrationError(
      "Zotero could not retrieve the requested references.",
      "ZOTERO_API_ERROR",
      response.status === 429 ? 429 : 502
    );
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!Array.isArray(payload)) {
    throw new ZoteroIntegrationError(
      "Zotero returned an unexpected response.",
      "ZOTERO_API_ERROR",
      502
    );
  }

  return {
    zoteroUserId: connection.zoteroUserId,
    items: payload
      .map(normalizeZoteroItem)
      .filter((item): item is ZoteroReferenceItem => item !== null),
  };
}
