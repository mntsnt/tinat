"use client";

import { useEffect, useState } from "react";
import { CloudOff, Loader2, RefreshCw, Wifi } from "lucide-react";

export function OfflineSyncStatusBar({
  queuedCount = 0,
  syncing = false,
  error,
  onSync,
}: {
  queuedCount?: number;
  syncing?: boolean;
  error?: string;
  onSync?: () => void;
}) {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${online ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/10"}`}>
      <div className="flex items-center gap-2">
        {syncing ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : online ? <Wifi className="h-4 w-4 text-emerald-600" /> : <CloudOff className="h-4 w-4 text-amber-700" />}
        <span className="font-medium text-foreground">{!online ? "Offline — submissions will be saved locally" : syncing ? "Syncing queued submissions…" : queuedCount ? `${queuedCount} submission${queuedCount === 1 ? "" : "s"} queued` : "All submissions synced"}</span>
        {error && <span className="text-red-600">{error}</span>}
      </div>
      {onSync && (
        <button type="button" onClick={onSync} disabled={!online || syncing} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1.5 font-medium text-foreground disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} /> Sync now
        </button>
      )}
    </div>
  );
}
