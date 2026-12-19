"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { PlatformStatusSnapshot, ServiceHealthState } from "@/lib/status/service";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";

const STATUS_BADGE: Record<
  ServiceHealthState,
  {
    label: string;
    pillClass: string;
    iconClass: string;
  }
> = {
  operational: {
    label: "Operational",
    pillClass:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    iconClass: "text-emerald-600 dark:text-emerald-400",
  },
  degraded: {
    label: "Degraded",
    pillClass:
      "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    iconClass: "text-amber-600 dark:text-amber-400",
  },
  outage: {
    label: "Outage",
    pillClass:
      "border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    iconClass: "text-rose-600 dark:text-rose-400",
  },
};

function StatusIcon({
  status,
  className,
}: {
  status: ServiceHealthState;
  className?: string;
}) {
  if (status === "outage") return <XCircle className={className} />;
  if (status === "degraded") return <AlertTriangle className={className} />;
  return <CheckCircle2 className={className} />;
}

export function StatusPageClient({
  initialSnapshot,
}: {
  initialSnapshot: PlatformStatusSnapshot;
}) {
  const [snapshot, setSnapshot] = useState<PlatformStatusSnapshot>(initialSnapshot);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    platform: true,
  });
  const [refreshing, setRefreshing] = useState(false);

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

  const heroRingClass =
    snapshot.overall === "outage"
      ? "bg-rose-500/10 ring-rose-500/20 text-rose-600 dark:text-rose-400"
      : snapshot.overall === "degraded"
      ? "bg-amber-500/10 ring-amber-500/20 text-amber-600 dark:text-amber-400"
      : "bg-emerald-500/10 ring-emerald-500/20 text-emerald-600 dark:text-emerald-400";

  const formattedCheckedAt = new Date(snapshot.checkedAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Minimal Header */}
      <header className="border-b border-border/70 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="inline-flex items-center gap-2 hover:opacity-85 transition-opacity">
              <TinatLogo size={22} showText variant="color" />
            </Link>
            <span className="text-border">/</span>
            <span className="text-xs font-medium text-muted-foreground">Status</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              <span>{refreshing ? "Checking" : "Refresh"}</span>
            </button>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {/* Hero Status Summary */}
        <section className="mb-10 flex flex-col items-center text-center">
          <div
            className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full ring-8 ${heroRingClass}`}
          >
            <StatusIcon status={snapshot.overall} className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {snapshot.headline}
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">
            Last checked {formattedCheckedAt}
            {snapshot.dbLatencyMs !== null ? ` · Database ${snapshot.dbLatencyMs} ms` : ""}
          </p>
        </section>

        {/* Service Groups Card */}
        <section
          aria-label="Platform services"
          className="overflow-hidden rounded-md border border-border bg-card shadow-xs"
        >
          <div className="divide-y divide-border">
            {snapshot.groups.map((group) => {
              const badge = STATUS_BADGE[group.status];
              const isExpanded = Boolean(expandedIds[group.id]);

              return (
                <div key={group.id} className="bg-card">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={isExpanded}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/40 sm:px-5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate text-sm font-semibold text-foreground">
                        {group.name}
                      </span>
                    </div>

                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.pillClass}`}
                    >
                      <StatusIcon status={group.status} className={`h-3.5 w-3.5 ${badge.iconClass}`} />
                      {badge.label}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-border/60 bg-muted/15 px-4 py-3 sm:px-5 space-y-2.5">
                      {group.items.map((item) => {
                        const itemBadge = STATUS_BADGE[item.status];
                        return (
                          <div
                            key={item.id}
                            className="flex flex-col gap-1 rounded-sm border border-border/70 bg-background px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <StatusIcon
                                  status={item.status}
                                  className={`h-3.5 w-3.5 shrink-0 ${itemBadge.iconClass}`}
                                />
                                <span className="text-xs font-semibold text-foreground">
                                  {item.name}
                                </span>
                                <span className="text-[11px] text-muted-foreground font-mono">
                                  {item.target}
                                </span>
                              </div>
                              <p className="mt-1 pl-5 text-xs text-muted-foreground">
                                {item.detail}
                              </p>
                            </div>

                            <span
                              className={`ml-5 shrink-0 text-xs font-medium sm:ml-4 ${itemBadge.iconClass}`}
                            >
                              {item.latencyMs !== undefined && item.latencyMs !== null
                                ? `${item.latencyMs} ms`
                                : itemBadge.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-border/60 py-6">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:px-6">
          <span>Tinat Health Research Platform</span>
          <div className="flex items-center gap-4">
            <Link href="/transparency" className="hover:text-foreground transition-colors">
              Transparency Report
            </Link>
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
        </div>
      </footer>
    </div>
  );
}
