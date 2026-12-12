"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Users,
  ChevronRight,
  ArrowUpRight,
  Search,
  RefreshCw,
} from "lucide-react";
import { ETHIOPIA_DOTS } from "../../components/admin/ethiopiaMapData";
import type { GeographicSnapshot } from "@/lib/admin/geographic";

interface GeographicReachClientProps {
  initialSnapshot: GeographicSnapshot;
}

type FilterMode = "all" | "researchers" | "participants";
type MobileTab = "map" | "list";

const POLL_INTERVAL_MS = 20_000;

export function GeographicReachClient({ initialSnapshot }: GeographicReachClientProps) {
  const [snapshot, setSnapshot] = useState<GeographicSnapshot>(initialSnapshot);
  const [filterMode, setFilterMode] = useState<FilterMode>("all");
  const [selectedPointId, setSelectedPointId] = useState<string>(
    () =>
      initialSnapshot.hubs.find((h) => h.total > 0 || h.activeStudies > 0)?.id ||
      initialSnapshot.hubs[0]?.id ||
      "addis"
  );
  const [hoveredPointId, setHoveredPointId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [mobileTab, setMobileTab] = useState<MobileTab>("map");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mounted, setMounted] = useState(false);

  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const refreshSnapshot = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    try {
      const res = await fetch("/api/admin/dashboard/stats", { cache: "no-store" });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.geographic) {
        setSnapshot(payload.geographic);
      }
    } catch {
      // Non-fatal background polling error
    } finally {
      if (manual) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      void refreshSnapshot(false);
    }, POLL_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshSnapshot(false);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [refreshSnapshot]);

  const activePointId = hoveredPointId || selectedPointId;

  const hubs = useMemo(() => {
    return [...snapshot.hubs].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [snapshot.hubs]);

  const activeHubs = useMemo(
    () => hubs.filter((h) => h.total > 0 || h.activeStudies > 0),
    [hubs]
  );

  const activePoint = useMemo(() => {
    return hubs.find((l) => l.id === activePointId) || hubs[0];
  }, [hubs, activePointId]);

  const getFilteredCount = (hub: (typeof hubs)[number]) => {
    if (filterMode === "researchers") return hub.researchers;
    if (filterMode === "participants") return hub.participants;
    return hub.total;
  };

  const filteredLocations = useMemo(() => {
    if (!searchQuery.trim()) return hubs;
    const q = searchQuery.toLowerCase();
    return hubs.filter(
      (loc) =>
        loc.name.toLowerCase().includes(q) ||
        loc.region.toLowerCase().includes(q) ||
        loc.institutions.toLowerCase().includes(q)
    );
  }, [hubs, searchQuery]);

  const selectHub = (id: string) => {
    setSelectedPointId(id);
    const targetEl = document.getElementById(`hub-item-${id}`);
    if (targetEl && listContainerRef.current) {
      targetEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  };

  const addisHub = snapshot.hubs[0];
  const { totals } = snapshot;

  return (
    <div className="flex h-full w-full min-h-0 flex-col overflow-hidden bg-background p-4 md:p-6 gap-4 max-w-[1600px] mx-auto">
      {/* Compact Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between shrink-0">
        <div>
          <nav className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <Link href="/admin" className="hover:text-foreground transition-colors">
              Admin
            </Link>
            <ChevronRight className="h-3 w-3" />
            <span className="text-foreground font-medium">Geographic</span>
          </nav>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold tracking-tight text-foreground">Geographic Reach</h1>
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live · {totals.activeHubs} active {totals.activeHubs === 1 ? "hub" : "hubs"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-md border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filterMode === "all"
                  ? "bg-emerald-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              All ({totals.users})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("researchers")}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filterMode === "researchers"
                  ? "bg-emerald-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Researchers ({totals.researchers})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("participants")}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                filterMode === "participants"
                  ? "bg-emerald-600 text-white"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Participants ({totals.participants})
            </button>
          </div>

          <div className="flex lg:hidden rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setMobileTab("map")}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium ${
                mobileTab === "map" ? "bg-background text-foreground shadow-2xs" : "text-muted-foreground"
              }`}
            >
              Map
            </button>
            <button
              type="button"
              onClick={() => setMobileTab("list")}
              className={`rounded-sm px-2.5 py-1 text-xs font-medium ${
                mobileTab === "list" ? "bg-background text-foreground shadow-2xs" : "text-muted-foreground"
              }`}
            >
              Regions
            </button>
          </div>

          <button
            type="button"
            onClick={() => void refreshSnapshot(true)}
            disabled={isRefreshing}
            aria-label="Refresh geographic distribution"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>

          <Link
            href="/admin/users"
            className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-muted transition-colors"
          >
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
            Users
          </Link>
        </div>
      </header>

      {/* Main Split View */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 overflow-hidden">
        {/* Left Column: Real User-Driven Map Canvas */}
        <div
          className={`lg:col-span-8 flex flex-col h-full min-h-0 rounded-md border border-border bg-[#070b0e] text-white overflow-hidden relative ${
            mobileTab === "list" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Map Top Strip */}
          <div className="relative z-10 flex items-center justify-between border-b border-white/10 px-4 py-2.5 sm:px-5 bg-black/30 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-semibold text-white truncate">
                Registered Distribution
              </span>
              {mounted && (
                <span className="text-[11px] text-neutral-400 hidden sm:inline">
                  &bull; {totals.mappedUsers} mapped / {totals.unassignedUsers} unassigned
                </span>
              )}
            </div>

            {activePoint && (
              <span className="inline-flex items-center gap-1.5 rounded-sm bg-white/5 border border-white/10 px-2 py-0.5 text-[11px] font-medium text-neutral-200 shrink-0">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    getFilteredCount(activePoint) > 0 ? "bg-emerald-400" : "bg-neutral-500"
                  }`}
                />
                {activePoint.name}
              </span>
            )}
          </div>

          {/* SVG Map */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center p-3 sm:p-4 overflow-hidden">
            <div className="relative w-full h-full max-h-[calc(100vh-270px)] sm:max-h-[calc(100vh-250px)] aspect-[600/500] flex items-center justify-center">
              <svg viewBox="0 0 600 500" className="w-full h-full select-none max-h-full">
                <defs>
                  <filter id="emerald-glow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Subtle reference rings only if active nodes exist */}
                {activeHubs.length > 0 && addisHub && (
                  <>
                    {[80, 160, 240].map((radius) => (
                      <circle
                        key={radius}
                        cx={addisHub.x}
                        cy={addisHub.y}
                        r={radius}
                        fill="none"
                        stroke="rgba(16, 185, 129, 0.1)"
                        strokeDasharray="3 5"
                        strokeWidth={1}
                      />
                    ))}
                  </>
                )}

                {/* Base Ethiopia Dot Silhouette — highlights ONLY around populated hubs */}
                <g>
                  {ETHIOPIA_DOTS.map(([x, y], idx) => {
                    const isNearActive = activeHubs.some((hub) => {
                      const dx = x - hub.x;
                      const dy = y - hub.y;
                      return dx * dx + dy * dy < 38 * 38;
                    });

                    return (
                      <circle
                        key={idx}
                        cx={x}
                        cy={y}
                        r={isNearActive ? 2 : 1.4}
                        className={
                          isNearActive
                            ? "fill-emerald-400/75 transition-colors duration-300"
                            : "fill-neutral-500/25"
                        }
                      />
                    );
                  })}
                </g>

                {/* Connection lines ONLY between hubs with real active users */}
                {activeHubs.length > 1 &&
                  activeHubs.map((hub) => {
                    if (!activePoint || hub.id === activePoint.id || getFilteredCount(activePoint) === 0) {
                      return null;
                    }
                    return (
                      <line
                        key={`line-${hub.id}`}
                        x1={activePoint.x}
                        y1={activePoint.y}
                        x2={hub.x}
                        y2={hub.y}
                        stroke="rgba(16, 185, 129, 0.2)"
                        strokeWidth={0.8}
                        strokeDasharray="2 3"
                      />
                    );
                  })}

                {/* Hub Markers: Quiet muted dots when empty; glowing nodes only when populated */}
                {hubs.map((loc) => {
                  const displayCount = getFilteredCount(loc);
                  const hasUsers = displayCount > 0 || loc.activeStudies > 0;
                  const isSelected = loc.id === activePointId;

                  return (
                    <g
                      key={loc.id}
                      className="cursor-pointer"
                      onClick={() => selectHub(loc.id)}
                      onMouseEnter={() => setHoveredPointId(loc.id)}
                      onMouseLeave={() => setHoveredPointId(null)}
                    >
                      {hasUsers ? (
                        <>
                          {isSelected && (
                            <circle
                              cx={loc.x}
                              cy={loc.y}
                              r={13}
                              fill="none"
                              stroke="#10b981"
                              strokeWidth={1.5}
                              className="animate-ping origin-center opacity-70"
                            />
                          )}
                          <circle
                            cx={loc.x}
                            cy={loc.y}
                            r={isSelected ? 7 : 4.5}
                            fill={isSelected ? "#10b981" : "#059669"}
                            filter="url(#emerald-glow)"
                          />
                          <circle cx={loc.x} cy={loc.y} r={isSelected ? 2.5 : 1.8} fill="#ffffff" />
                          <g transform={`translate(${loc.x + 8}, ${loc.y - 9})`} className="pointer-events-none">
                            <rect
                              x={0}
                              y={0}
                              width={loc.name.length * 6 + 28}
                              height={18}
                              rx={4}
                              fill={isSelected ? "#04261b" : "#091410"}
                              stroke={isSelected ? "#10b981" : "rgba(16,185,129,0.35)"}
                              strokeWidth={1}
                            />
                            <text
                              x={6}
                              y={12.5}
                              fill="#ecfdf5"
                              fontSize={8.5}
                              fontWeight={600}
                              fontFamily="sans-serif"
                            >
                              {loc.name}
                            </text>
                            <text
                              x={loc.name.length * 6 + 10}
                              y={12.5}
                              fill="#34d399"
                              fontSize={8}
                              fontWeight={700}
                              fontFamily="monospace"
                            >
                              {displayCount}
                            </text>
                          </g>
                        </>
                      ) : (
                        <>
                          <circle
                            cx={loc.x}
                            cy={loc.y}
                            r={isSelected ? 4 : 2.2}
                            fill={isSelected ? "#9ca3af" : "rgba(163, 163, 163, 0.4)"}
                          />
                          {isSelected && (
                            <g transform={`translate(${loc.x + 7}, ${loc.y - 8})`} className="pointer-events-none">
                              <rect
                                x={0}
                                y={0}
                                width={loc.name.length * 5.8 + 14}
                                height={16}
                                rx={4}
                                fill="#11161a"
                                stroke="rgba(255,255,255,0.16)"
                                strokeWidth={1}
                              />
                              <text
                                x={6}
                                y={11}
                                fill="#d4d4d8"
                                fontSize={8}
                                fontFamily="sans-serif"
                              >
                                {loc.name}
                              </text>
                            </g>
                          )}
                        </>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* Bottom Insight Bar */}
          {activePoint && (
            <div className="relative z-10 border-t border-white/10 bg-black/40 px-4 py-2.5 sm:px-5 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">{activePoint.name}</span>
                    <span className="rounded-sm bg-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300">
                      {activePoint.region}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-400 truncate mt-0.5" title={activePoint.institutions}>
                    {activePoint.institutions}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 text-xs">
                  <span className="rounded-sm bg-white/5 px-2.5 py-1 border border-white/10 font-mono text-white">
                    {activePoint.researchers}{" "}
                    <span className="text-[10px] text-neutral-400 font-sans">researchers</span>
                  </span>
                  <span className="rounded-sm bg-white/5 px-2.5 py-1 border border-white/10 font-mono text-emerald-400">
                    {activePoint.participants}{" "}
                    <span className="text-[10px] text-neutral-400 font-sans">participants</span>
                  </span>
                  <span className="rounded-sm bg-white/5 px-2.5 py-1 border border-white/10 font-mono text-teal-300">
                    {activePoint.activeStudies}{" "}
                    <span className="text-[10px] text-neutral-400 font-sans">studies</span>
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Real Breakdown List */}
        <div
          className={`lg:col-span-4 flex flex-col h-full min-h-0 rounded-md border border-border bg-card overflow-hidden ${
            mobileTab === "map" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="p-3.5 border-b border-border bg-muted/20 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-foreground">Regional Breakdown</h2>
                <p className="text-[11px] text-muted-foreground">
                  Matched via user institution profiles
                </p>
              </div>
              <span className="rounded-sm border border-border bg-background px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                {totals.unassignedUsers} unmapped
              </span>
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter city or institution..."
                className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-3 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div
            ref={listContainerRef}
            className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1 [scrollbar-gutter:stable]"
          >
            {filteredLocations.map((loc) => {
              const isSelected = loc.id === activePointId;
              const count = getFilteredCount(loc);

              return (
                <button
                  key={loc.id}
                  id={`hub-item-${loc.id}`}
                  type="button"
                  onClick={() => selectHub(loc.id)}
                  className={`w-full text-left p-2.5 rounded-md border transition-colors cursor-pointer ${
                    isSelected
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-transparent hover:border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full shrink-0 ${
                            count > 0 ? "bg-emerald-500" : "bg-muted-foreground/40"
                          }`}
                        />
                        <span className="text-xs font-semibold text-foreground truncate">
                          {loc.name}
                        </span>
                        <span className="text-[10px] text-muted-foreground">&bull; {loc.region}</span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate mt-0.5 pl-3.5">
                        {loc.institutions}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold font-mono text-foreground">{count}</span>
                      <span className="text-[10px] text-muted-foreground block font-mono">
                        {loc.sharePercent}%
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="p-2.5 border-t border-border bg-muted/20 shrink-0 flex items-center justify-between text-xs">
            <span className="text-[11px] text-muted-foreground">
              {totals.activeStudies} active studies &bull; {totals.responses} responses
            </span>
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Directory
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
