"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  LoaderCircle,
  Unlink,
} from "lucide-react";

interface GoogleStatus {
  connected: boolean;
}

interface OrcidStatus {
  connected: boolean;
  orcidId: string | null;
}

interface ZoteroStatus {
  connected: boolean;
  zoteroUserId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readApiResponse(
  response: Response,
  requestLabel: string
): Promise<Record<string, unknown>> {
  const body = await response.text();
  let payload: unknown = null;
  try {
    payload = body ? JSON.parse(body) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const apiError =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `${requestLabel} failed (HTTP ${response.status}).`;
    throw new Error(apiError);
  }
  if (!isRecord(payload)) {
    throw new Error(
      `${requestLabel} returned an invalid response (HTTP ${response.status}).`
    );
  }
  return payload;
}

function messageForStatus(status: string | null, provider: string): string | null {
  if (!status || status === "connected") return null;
  if (status === "cancelled") return `${provider} connection was cancelled.`;
  if (status === "already-linked") return "That ORCID iD is already linked to another Tinat account.";
  if (status === "configuration-error" && provider === "ORCID") {
    return "ORCID setup is incomplete. Check its credentials, ORCID_ENVIRONMENT, and exact production callback URL.";
  }
  if (status === "configuration-error") {
    return "Zotero setup is incomplete. Check its credentials, integration encryption key, and exact production callback URL.";
  }
  return `${provider} could not be connected. Please try again.`;
}

function messageForGoogleStatus(status: string | null): string | null {
  if (!status || status === "connected" || status === "cancelled") return null;
  if (status === "configuration-error") {
    return "Google Drive is not configured on the server.";
  }
  if (status === "permission-denied") {
    return "You need project data clearance to connect Google Drive for export.";
  }
  return "Google Drive could not be connected. Please try again.";
}

function ConnectorLogo({ provider }: { provider: "google" | "orcid" | "zotero" }) {
  if (provider === "google") {
    return (
      <svg aria-hidden="true" viewBox="0 0 48 48" className="h-9 w-9 shrink-0">
        <path fill="#00832d" d="M17.3 6h13.4l15 26H32.3z" />
        <path fill="#0066da" d="M32.3 32h13.4L39 43.5H12.3l6.7-11.5z" />
        <path fill="#ffba00" d="M17.3 6 3.8 29.5l6.7 11.6L24 17.5z" />
        <path fill="#2684fc" d="m3.8 29.5 6.7 11.6h13.4l6.7-11.6z" />
      </svg>
    );
  }

  if (provider === "orcid") {
    return (
      <svg aria-hidden="true" viewBox="0 0 36 36" className="h-9 w-9 shrink-0">
        <rect width="36" height="36" rx="8" fill="#fff" />
        <circle cx="18" cy="18" r="13" fill="#a6ce39" />
        <text
          x="18"
          y="23"
          fill="#fff"
          fontFamily="Arial, sans-serif"
          fontSize="13"
          fontWeight="700"
          textAnchor="middle"
        >
          iD
        </text>
      </svg>
    );
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" className="h-9 w-9 shrink-0">
      <rect width="36" height="36" rx="8" fill="#4b6b9b" />
      <path
        d="M10 10h16v3L14 23h12v3H10v-3l12-10H10z"
        fill="#fff"
      />
    </svg>
  );
}

export function IntegrationConnections({ embedded = false }: { embedded?: boolean } = {}) {
  const [google, setGoogle] = useState<GoogleStatus | null>(null);
  const [orcid, setOrcid] = useState<OrcidStatus | null>(null);
  const [zotero, setZotero] = useState<ZoteroStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyProvider, setBusyProvider] = useState<"orcid" | "zotero" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadConnections = useCallback(async () => {
    const [googleResponse, orcidResponse, zoteroResponse] = await Promise.all([
      fetch("/api/integrations/google/status", { cache: "no-store" }),
      fetch("/api/integrations/orcid/status", { cache: "no-store" }),
      fetch("/api/integrations/zotero/status", { cache: "no-store" }),
    ]);
    const [googleData, orcidData, zoteroData] = await Promise.all([
      readApiResponse(googleResponse, "Google Drive status"),
      readApiResponse(orcidResponse, "ORCID status"),
      readApiResponse(zoteroResponse, "Zotero status"),
    ]);
    if (
      typeof googleData.connected !== "boolean" ||
      typeof orcidData.connected !== "boolean" ||
      typeof zoteroData.connected !== "boolean"
    ) {
      throw new Error("The connected-services response was invalid.");
    }
    setGoogle({ connected: googleData.connected });
    setOrcid({
      connected: orcidData.connected,
      orcidId: typeof orcidData.orcidId === "string" ? orcidData.orcidId : null,
    });
    setZotero({
      connected: zoteroData.connected,
      zoteroUserId:
        typeof zoteroData.zoteroUserId === "string"
          ? zoteroData.zoteroUserId
          : null,
    });
  }, []);

  useEffect(() => {
    let active = true;
    loadConnections()
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load connected services."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const url = new URL(window.location.href);
    const googleStatus = url.searchParams.get("googleIntegration");
    const orcidStatus = url.searchParams.get("orcidIntegration");
    const zoteroStatus = url.searchParams.get("zoteroIntegration");
    const callbackMessage =
      messageForGoogleStatus(googleStatus) ||
      messageForStatus(orcidStatus, "ORCID") ||
      messageForStatus(zoteroStatus, "Zotero");
    if (googleStatus || orcidStatus || zoteroStatus) {
      if (
        googleStatus === "connected" ||
        orcidStatus === "connected" ||
        zoteroStatus === "connected"
      ) {
        setNotice(
          googleStatus === "connected"
            ? "Google Drive connected."
            : "Your research service is connected."
        );
      } else if (callbackMessage) {
        setError(callbackMessage);
      }
      url.searchParams.delete("googleIntegration");
      url.searchParams.delete("orcidIntegration");
      url.searchParams.delete("zoteroIntegration");
      window.history.replaceState(null, "", url);
    }

    return () => {
      active = false;
    };
  }, [loadConnections]);

  async function disconnect(provider: "orcid" | "zotero") {
    setBusyProvider(provider);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/integrations/${provider}/status`, {
        method: "DELETE",
      });
      await readApiResponse(response, `Disconnect ${provider}`);
      await loadConnections();
      setNotice(`${provider === "orcid" ? "ORCID" : "Zotero"} disconnected.`);
    } catch (disconnectError) {
      setError(
        disconnectError instanceof Error
          ? disconnectError.message
          : "Could not disconnect the service."
      );
    } finally {
      setBusyProvider(null);
    }
  }

  const inner = (
    <div className={embedded ? "grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8" : "grid gap-6 p-5 sm:p-6 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8"}>
        <div>
          <h2 className="text-sm font-semibold text-foreground">Apps</h2>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Connect your research tools. Each connection is yours, and Tinat
            only uses it for the features described here.
          </p>
        </div>

        <div className="min-w-0">
          {error && (
            <p
              role="alert"
              className="mb-3 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {notice && (
            <p
              role="status"
              className="mb-3 rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300"
            >
              {notice}
            </p>
          )}

          <div className="divide-y divide-border">
            <article className="flex min-h-24 flex-col gap-4 py-4 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <ConnectorLogo provider="google" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">
                    Google Drive
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Create a spreadsheet in your Drive when you export a
                    project dataset. Tinat does not read existing files.
                  </p>
                </div>
              </div>
              {loading ? (
                <LoaderCircle
                  aria-label="Checking Google Drive connection"
                  className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                />
              ) : google?.connected ? (
                <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                  <span className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-4 w-4" />
                    Connected
                  </span>
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Manage access
                  </a>
                </div>
              ) : (
                <a
                  href="/api/integrations/google/connect"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  Connect with Google
                </a>
              )}
            </article>

            <article className="flex min-h-24 flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <ConnectorLogo provider="orcid" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">ORCID</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Verify and display your ORCID iD. Tinat does not edit your
                    record; revoke access in your ORCID trusted-organizations
                    settings.
                  </p>
                  {orcid?.connected && orcid.orcidId && (
                    <a
                      href={`https://orcid.org/${orcid.orcidId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                    >
                      {orcid.orcidId} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </div>
              {loading ? (
                <LoaderCircle
                  aria-label="Checking ORCID connection"
                  className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                />
              ) : orcid?.connected ? (
                <button
                  type="button"
                  disabled={busyProvider !== null}
                  onClick={() => void disconnect("orcid")}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
                >
                  {busyProvider === "orcid" ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unlink className="h-4 w-4" />
                  )}
                  Disconnect
                </button>
              ) : (
                <a
                  href="/api/integrations/orcid/connect"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  Connect ORCID
                </a>
              )}
            </article>

            <article className="flex min-h-24 flex-col gap-4 py-4 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <ConnectorLogo provider="zotero" />
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-foreground">Zotero</h3>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Import citation details from your library. Tinat does not
                    read notes or attachments or write to Zotero.
                  </p>
                  {zotero?.connected && zotero.zoteroUserId && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Connected Zotero user ID: {zotero.zoteroUserId}
                    </p>
                  )}
                </div>
              </div>
              {loading ? (
                <LoaderCircle
                  aria-label="Checking Zotero connection"
                  className="h-4 w-4 shrink-0 animate-spin text-muted-foreground"
                />
              ) : zotero?.connected ? (
                <button
                  type="button"
                  disabled={busyProvider !== null}
                  onClick={() => void disconnect("zotero")}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
                >
                  {busyProvider === "zotero" ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <Unlink className="h-4 w-4" />
                  )}
                  Disconnect
                </button>
              ) : (
                <a
                  href="/api/integrations/zotero/connect"
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  Connect Zotero
                </a>
              )}
            </article>
          </div>
        </div>
      </div>
  );

  if (embedded) return inner;

  return (
    <section
      id="integrations"
      className="scroll-mt-6 rounded-md border border-border bg-card"
    >
      {inner}
    </section>
  );
}
