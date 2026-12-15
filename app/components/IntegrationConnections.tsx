"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, LoaderCircle, Unlink } from "lucide-react";

interface OrcidStatus {
  connected: boolean;
  orcidId: string | null;
}

interface ZoteroStatus {
  connected: boolean;
  zoteroUserId: string | null;
}

function messageForStatus(status: string | null, provider: string): string | null {
  if (!status || status === "connected") return null;
  if (status === "cancelled") return `${provider} connection was cancelled.`;
  if (status === "already-linked") return "That ORCID iD is already linked to another Tinat account.";
  if (status === "configuration-error") return `${provider} is not configured on the server.`;
  return `${provider} could not be connected. Please try again.`;
}

export function IntegrationConnections() {
  const [orcid, setOrcid] = useState<OrcidStatus | null>(null);
  const [zotero, setZotero] = useState<ZoteroStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyProvider, setBusyProvider] = useState<"orcid" | "zotero" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadConnections = useCallback(async () => {
    const [orcidResponse, zoteroResponse] = await Promise.all([
      fetch("/api/integrations/orcid/status", { cache: "no-store" }),
      fetch("/api/integrations/zotero/status", { cache: "no-store" }),
    ]);
    const [orcidData, zoteroData] = await Promise.all([
      orcidResponse.json(),
      zoteroResponse.json(),
    ]);
    if (!orcidResponse.ok || !zoteroResponse.ok) {
      throw new Error("Could not load connected services.");
    }
    setOrcid(orcidData);
    setZotero(zoteroData);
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
    const orcidStatus = url.searchParams.get("orcidIntegration");
    const zoteroStatus = url.searchParams.get("zoteroIntegration");
    const callbackMessage =
      messageForStatus(orcidStatus, "ORCID") ||
      messageForStatus(zoteroStatus, "Zotero");
    if (callbackMessage) {
      if (
        orcidStatus === "connected" ||
        zoteroStatus === "connected"
      ) {
        setNotice("Your research service is connected.");
      } else {
        setError(callbackMessage);
      }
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
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Could not disconnect ${provider}.`);
      }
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

  return (
    <section
      id="integrations"
      className="scroll-mt-6 rounded-md border border-border bg-card"
    >
      <div className="border-b border-border px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold text-foreground">Research integrations</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Connect your researcher identity and reference library. Tinat only requests the access described below.
        </p>
      </div>

      <div className="space-y-4 p-5 sm:p-6">
        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-md border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700 dark:text-emerald-300">
            {notice}
          </p>
        )}

        <article className="flex flex-col gap-4 rounded-md border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">ORCID</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Verify and display your ORCID iD. Tinat does not edit your record; revoke its authorization in your ORCID trusted-organizations settings.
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
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : orcid?.connected ? (
            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={() => void disconnect("orcid")}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
            >
              {busyProvider === "orcid" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Unlink className="h-4 w-4" />}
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

        <article className="flex flex-col gap-4 rounded-md border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">Zotero</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Import citation details from your personal library. Tinat does not read notes or attachments and cannot write to Zotero.
            </p>
            {zotero?.connected && zotero.zoteroUserId && (
              <p className="mt-2 text-xs text-muted-foreground">
                Connected Zotero user ID: {zotero.zoteroUserId}
              </p>
            )}
          </div>
          {loading ? (
            <LoaderCircle className="h-4 w-4 animate-spin text-muted-foreground" />
          ) : zotero?.connected ? (
            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={() => void disconnect("zotero")}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-60"
            >
              {busyProvider === "zotero" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Unlink className="h-4 w-4" />}
              Disconnect
            </button>
          ) : (
            <a
              href="/api/integrations/zotero/connect"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              <CheckCircle2 className="h-4 w-4" />
              Connect Zotero
            </a>
          )}
        </article>
      </div>
    </section>
  );
}
