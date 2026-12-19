"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import type { PlatformStatusSnapshot, ServiceHealthState } from "@/lib/status/service";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";

const STATUS_STYLE: Record<
  ServiceHealthState,
  {
    label: string;
    dotClass: string;
    textClass: string;
  }
> = {
  operational: {
    label: "Operational",
    dotClass: "bg-emerald-500",
    textClass: "text-emerald-700 dark:text-emerald-400",
  },
  degraded: {
    label: "Degraded",
    dotClass: "bg-amber-500",
    textClass: "text-amber-700 dark:text-amber-400",
  },
  outage: {
    label: "Outage",
    dotClass: "bg-rose-500",
    textClass: "text-rose-700 dark:text-rose-400",
  },
};

export function StatusPageClient({
  initialSnapshot,
}: {
  initialSnapshot: PlatformStatusSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<PlatformStatusSnapshot>(initialSnapshot);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);
  const [checkedLabel, setCheckedLabel] = useState<string>(() =>
    initialSnapshot.checkedAt.slice(11, 19) + " UTC"
  );

  useEffect(() => {
    setCheckedLabel(
      new Date(snapshot.checkedAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
      })
    );
  }, [snapshot.checkedAt]);

  const toggleGroup = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.ok || res.status === 503) {
        const data = (await res.json()) as PlatformStatusSnapshot;
        if (data?.groups) {
          setSnapshot(data);
        }
      }
    } catch {
      // Keep last known snapshot on transient client network failure
    } finally {
      setRefreshing(false);
    }
  };

  const overall = STATUS_STYLE[snapshot.overall];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Single Minimal Header */}
      <header className="border-b border-border/70">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
            <Link href="/" className="inline-flex items-center hover:opacity-85 transition-opacity">
              <TinatLogo size={20} showText variant="color" />
            </Link>
            <span>/</span>
            <span>Status</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-border px-2.5 text-xs text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>{refreshing ? "Checking" : "Refresh"}</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6 sm:py-12 space-y-8">
        {/* Summary */}
        <section className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${overall.dotClass}`} />
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {snapshot.headline}
            </h1>
          </div>
          <p className="text-xs font-mono text-muted-foreground pl-5">
            Checked {checkedLabel}
            {snapshot.dbLatencyMs !== null ? ` · DB ${snapshot.dbLatencyMs} ms` : ""}
          </p>
        </section>

        {/* Flat Service List */}
        <section
          aria-label="Platform services"
          className="rounded-md border border-border divide-y divide-border bg-card"
        >
          {snapshot.groups.map((group) => {
            const style = STATUS_STYLE[group.status];
            const isExpanded = Boolean(expandedIds[group.id]);

            return (
              <div key={group.id}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isExpanded}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/35"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="truncate text-sm font-medium text-foreground">
                      {group.name}
                    </span>
                  </div>

                  <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${style.textClass}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dotClass}`} />
                    {style.label}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-border/60 divide-y divide-border/50 bg-muted/15">
                    {group.items.map((item) => {
                      const itemStyle = STATUS_STYLE[item.status];
                      return (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 px-4 py-2.5 pl-9 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-foreground">
                              {item.name}
                              <span className="ml-2 font-mono text-[11px] font-normal text-muted-foreground">
                                {item.target}
                              </span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {item.detail}
                            </p>
                          </div>

                          <span className={`shrink-0 font-mono text-[11px] ${itemStyle.textClass}`}>
                            {item.latencyMs !== undefined && item.latencyMs !== null
                              ? `${item.latencyMs} ms`
                              : itemStyle.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 py-5">
        <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:px-6">
          <Link href="/" className="hover:text-foreground transition-colors">
            tinat.et
          </Link>
          <a
            href="mailto:contact.tinatet@gmail.com"
            className="hover:text-foreground transition-colors"
          >
            Support
          </a>
        </div>
      </footer>
    </div>
  );
}
