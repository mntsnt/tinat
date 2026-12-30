"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, RefreshCw, Send, Unlink } from "lucide-react";
import { Button } from "./ui/Button";

type TelegramStatus = {
  configured: boolean;
  botUsername: string | null;
  linked: boolean;
  telegramUsername: string | null;
  linkedAt: string | null;
};

export function TelegramConnectionCard({
  role,
  embedded = false,
}: {
  role?: string;
  embedded?: boolean;
}) {
  const [status, setStatus] = useState<TelegramStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [awaitingStart, setAwaitingStart] = useState(false);
  const [error, setError] = useState("");

  const loadStatus = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/telegram/link");
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (data?.error) setError(data.error);
        return;
      }
      const data = (await res.json()) as TelegramStatus;
      setStatus(data);
      if (data.linked) {
        setAwaitingStart(false);
      }
    } catch {
      // Keep quiet on transient network failures
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!awaitingStart) return;
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") {
        void loadStatus();
      }
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);
    return () => {
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [awaitingStart, loadStatus]);

  async function handleConnect() {
    setWorking(true);
    setError("");
    try {
      const res = await fetch("/api/telegram/link", { method: "POST" });
      const data = (await res.json().catch(() => null)) as
        | { url?: string; error?: string }
        | null;
      if (!res.ok || !data?.url) {
        throw new Error(data?.error || "Could not create Telegram link.");
      }
      setAwaitingStart(true);
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not connect Telegram.");
    } finally {
      setWorking(false);
    }
  }

  async function handleDisconnect() {
    setWorking(true);
    setError("");
    try {
      const res = await fetch("/api/telegram/link", { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || "Could not disconnect Telegram.");
      }
      setAwaitingStart(false);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect Telegram.");
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className={embedded ? "" : "mt-6 rounded-md border border-border bg-muted/20 p-4"}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
            <Send className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">Telegram Bot Alerts</h3>
              {status?.linked && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Connected
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {loading
                ? "Checking Telegram status..."
                : status?.linked
                  ? role === "RESEARCHER"
                    ? `Linked to ${status.telegramUsername ? `@${status.telegramUsername}` : "your Telegram account"}. Receive alerts for collector applications, comments, and study milestones.`
                    : role === "ADMIN"
                      ? `Linked to ${status.telegramUsername ? `@${status.telegramUsername}` : "your Telegram account"}. Use /menu in Telegram for platform overview and pending reviews.`
                      : `Linked to ${status.telegramUsername ? `@${status.telegramUsername}` : "your Telegram account"}. Receive alerts for collector decisions and comment replies.`
                  : status?.configured
                    ? role === "RESEARCHER"
                      ? "Link your Telegram account for instant alerts on collector applications, study comments, and milestones, plus quick access to your studies, forms, QR codes, and literature search."
                      : role === "ADMIN"
                        ? "Link your Telegram account for quick access to platform overview, active studies, pending ethics reviews, collector applications, and QR codes."
                        : "Link your Telegram account for instant alerts on collector application decisions and comment replies, plus quick access to studies, wallet, forms, QR codes, and Tinat Ask."
                    : "Telegram bot is not configured on the server yet."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!loading && status?.linked ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={working}
              onClick={handleDisconnect}
              className="gap-1.5 text-xs"
            >
              {working ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
              Disconnect
            </Button>
          ) : (
            !loading &&
            status?.configured && (
              <>
                <Button
                  type="button"
                  size="sm"
                  disabled={working}
                  onClick={handleConnect}
                  className="gap-1.5 bg-emerald-600 text-xs text-white hover:bg-emerald-700"
                >
                  {working ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3.5 w-3.5" />
                  )}
                  Connect Telegram
                </Button>
                {awaitingStart && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void loadStatus()}
                    className="gap-1.5 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                  </Button>
                )}
              </>
            )
          )}
        </div>
      </div>

      {awaitingStart && !status?.linked && (
        <p className="mt-3 rounded-sm border border-border bg-background px-3 py-2 text-[11px] text-muted-foreground">
          Press <strong className="text-foreground">Start</strong> in the opened Telegram chat (link expires in 10 minutes), then click <strong className="text-foreground">Refresh</strong>.
        </p>
      )}

      {error && (
        <p className="mt-3 rounded-sm border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
