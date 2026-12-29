"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { getOfflineSubmissions } from "@/lib/offlineQueue";

export function CollectorOfflineBadge() {
  const [unsyncedCount, setUnsyncedCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (typeof window === "undefined" || !("indexedDB" in window)) return;

    getOfflineSubmissions()
      .then((items) => {
        if (!active) return;
        const studyItems = items.filter((item) => item.kind === "study");
        setUnsyncedCount(studyItems.length);
      })
      .catch(() => {
        // Ignore IndexedDB unavailability (e.g., restricted browsing modes)
      });

    return () => {
      active = false;
    };
  }, []);

  if (unsyncedCount === 0) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
      <WifiOff className="h-3 w-3 shrink-0" />
      {unsyncedCount} unsynced offline
    </span>
  );
}
