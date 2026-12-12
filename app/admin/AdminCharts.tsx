"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { Activity, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/Card";
import type { ActivityPoint, PlatformActivityTimeline } from "@/lib/admin/activity";

type Props = {
  initialTimeline?: PlatformActivityTimeline;
  growthData?: ActivityPoint[];
  data?: ActivityPoint[];
};

const POLL_INTERVAL_MS = 30_000;

const tooltipStyle = {
  borderRadius: "6px",
  border: "1px solid var(--border)",
  backgroundColor: "var(--card)",
  color: "var(--foreground)",
  fontSize: "12px",
};

function formatTickLabel(value: string, mode: "daily" | "hourly"): string {
  try {
    if (!value) return "";
    const d = mode === "hourly" ? new Date(value) : parseISO(value);
    if (Number.isNaN(d.getTime())) return value;
    if (mode === "hourly") {
      return d.getHours() === 0 ? format(d, "MMM d") : format(d, "HH:mm");
    }
    return format(d, "MMM d");
  } catch {
    return value || "";
  }
}

function formatTooltipHeading(value: string, mode: "daily" | "hourly"): string {
  try {
    if (!value) return "";
    const d = mode === "hourly" ? new Date(value) : parseISO(value);
    if (Number.isNaN(d.getTime())) return value;
    return mode === "hourly"
      ? format(d, "MMM d, yyyy · HH:mm")
      : format(d, "EEE, MMM d, yyyy");
  } catch {
    return value || "";
  }
}

export function AdminCharts({ initialTimeline, growthData, data }: Props) {
  const fallbackSeries = initialTimeline?.daily ?? growthData ?? data ?? [];
  const [timeline, setTimeline] = useState<PlatformActivityTimeline>(
    initialTimeline ?? {
      daily: fallbackSeries,
      hourly: [],
      startDate: fallbackSeries[0]?.date ?? "",
      updatedAt: new Date().toISOString(),
    }
  );
  const [granularity, setGranularity] = useState<"daily" | "hourly">("daily");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [viewportWidth, setViewportWidth] = useState(800);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const stickToRightRef = useRef(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  const activeSeries = useMemo(() => {
    if (granularity === "hourly" && timeline.hourly.length > 0) {
      return timeline.hourly;
    }
    return timeline.daily;
  }, [granularity, timeline]);

  const syncScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
    stickToRightRef.current = maxScroll - el.scrollLeft <= 24;
  }, []);

  const refreshTimeline = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/dashboard/stats", { cache: "no-store" });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.activity) {
        setTimeline(payload.activity);
      }
    } catch {
      // Non-fatal background refresh error
    } finally {
      if (manual) setIsRefreshing(false);
    }
  }, []);

  // Poll continuously as time progresses and refresh immediately on tab focus
  useEffect(() => {
    const interval = setInterval(() => {
      void refreshTimeline(false);
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshTimeline(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshTimeline]);

  // Measure horizontal viewport width cleanly
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateWidth = () => {
      setViewportWidth(Math.max(300, Math.floor(el.clientWidth)));
      syncScrollButtons();
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [syncScrollButtons]);

  // Keep pinned to latest ("Now") when initialized, switching granularity, or updating while at the end
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (stickToRightRef.current) {
      el.scrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    }
    syncScrollButtons();
  }, [activeSeries, granularity, viewportWidth, syncScrollButtons]);

  const pxPerBucket = granularity === "hourly" ? 56 : 64;
  const chartWidth = Math.max(viewportWidth, activeSeries.length * pxPerBucket);

  const handleScrollBy = (direction: -1 | 1) => {
    const el = scrollRef.current;
    if (!el) return;
    const step = Math.max(220, Math.round(el.clientWidth * 0.7));
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  const handleJumpLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToRightRef.current = true;
    el.scrollTo({ left: Math.max(0, el.scrollWidth - el.clientWidth), behavior: "smooth" });
  };

  const startLabel = useMemo(() => {
    if (!timeline.startDate) return "";
    try {
      return format(parseISO(timeline.startDate), "MMM d, yyyy");
    } catch {
      return timeline.startDate;
    }
  }, [timeline.startDate]);

  const updatedLabel = useMemo(() => {
    try {
      return format(new Date(timeline.updatedAt), "HH:mm:ss");
    } catch {
      return "";
    }
  }, [timeline.updatedAt]);

  return (
    <Card className="min-w-0">
      <CardHeader className="pb-3 space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">Platform activity</CardTitle>
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live{mounted && updatedLabel ? ` · ${updatedLabel}` : ""}
              </span>
            </div>
            <CardDescription className="mt-1">
              {granularity === "daily"
                ? `Daily registrations, studies, and responses from ${startLabel || "launch"} to now (${activeSeries.length} ${activeSeries.length === 1 ? "day" : "days"})`
                : `Hourly registrations, studies, and responses over the last ${activeSeries.length} hours`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Granularity Toggle */}
            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
              <button
                type="button"
                onClick={() => {
                  stickToRightRef.current = true;
                  setGranularity("daily");
                }}
                className={`px-2.5 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                  granularity === "daily"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Daily (All time)
              </button>
              <button
                type="button"
                onClick={() => {
                  stickToRightRef.current = true;
                  setGranularity("hourly");
                }}
                className={`px-2.5 py-1 rounded-sm text-xs font-medium transition-colors cursor-pointer ${
                  granularity === "hourly"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Hourly (Live)
              </button>
            </div>

            {/* Horizontal Timeline Controls */}
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleScrollBy(-1)}
                disabled={!canScrollLeft}
                aria-label="Scroll earlier in timeline"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Earlier</span>
              </button>
              <button
                type="button"
                onClick={() => handleScrollBy(1)}
                disabled={!canScrollRight}
                aria-label="Scroll forward in timeline"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <span className="hidden sm:inline">Later</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleJumpLatest}
                disabled={!canScrollRight}
                className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                Now
              </button>
              <button
                type="button"
                onClick={() => void refreshTimeline(true)}
                disabled={isRefreshing}
                aria-label="Refresh live platform activity"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>
        </div>

        {/* Fixed Legend */}
        <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
            New users
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10b981]" />
            New studies
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#8b5cf6]" />
            Responses
          </span>
        </div>
      </CardHeader>

      <CardContent>
        {activeSeries.length > 0 ? (
          <div
            ref={scrollRef}
            onScroll={syncScrollButtons}
            className="w-full overflow-x-auto pb-2 [scrollbar-width:thin]"
          >
            <div style={{ width: `${chartWidth}px` }} className="h-[260px]">
              {mounted && (
                <AreaChart
                  width={chartWidth}
                  height={260}
                  data={activeSeries}
                  margin={{ top: 10, right: 16, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="adminUsersFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="adminStudiesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="adminResponsesFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="date"
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    tickFormatter={(val: string) => formatTickLabel(val, granularity)}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    labelFormatter={(val) => formatTooltipHeading(String(val || ""), granularity)}
                  />
                  <Area
                    type="monotone"
                    dataKey="users"
                    name="New users"
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="url(#adminUsersFill)"
                    dot={{ r: 2.5, fill: "#2563eb" }}
                    activeDot={{ r: 4 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="studies"
                    name="New studies"
                    stroke="#10b981"
                    strokeWidth={2}
                    fill="url(#adminStudiesFill)"
                    dot={{ r: 2.5, fill: "#10b981" }}
                    activeDot={{ r: 4 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="responses"
                    name="Responses"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    fill="url(#adminResponsesFill)"
                    dot={{ r: 2.5, fill: "#8b5cf6" }}
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-[190px] items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground">
            No platform activity to display yet.
          </div>
        )}
      </CardContent>
    </Card>
  );
}
