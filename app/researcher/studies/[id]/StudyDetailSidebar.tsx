"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { TinatLogo } from "@/app/components/ui/TinatLogo";
import { ThemeToggle } from "@/app/components/ThemeToggle";
import { DashboardNotificationBell } from "@/app/components/layout/DashboardNotificationBell";
import { GlobalSearch } from "@/app/components/layout/GlobalSearch";
import {
  LayoutDashboard,
  Brain,
  BarChart3,
  Calculator,
  ClipboardCheck,
  Users,
  MessageSquare,
  ArrowLeft,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Settings,
  ChevronUp,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  BookOpen,
} from "lucide-react";

interface StudyDetailSidebarProps {
  studyId: string;
  studyTitle: string;
  studyStatus: string;
  category?: string | null;
  activeView: string;
  totalResponses: number;
  totalCollectors: number;
  totalComments: number;
  userName: string;
  userEmail?: string;
  avatarUrl?: string | null;
}

const PRIMARY_STUDY_VIEW_IDS = new Set(["overview", "visualizations", "analysis-guide", "responses", "analysis", "calculators"]);

export function StudyDetailSidebar({
  studyId,
  studyTitle,
  studyStatus,
  category,
  activeView,
  totalResponses,
  totalCollectors,
  totalComments,
  userName,
  userEmail,
  avatarUrl,
}: StudyDetailSidebarProps) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [moreSectionsOpen, setMoreSectionsOpen] = useState(
    () => !PRIMARY_STUDY_VIEW_IDS.has(activeView)
  );

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("tinat_study_sidebar_collapsed", String(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    try {
      setIsCollapsed(localStorage.getItem("tinat_study_sidebar_collapsed") === "true");
    } catch {}
  }, []);

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const accountContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        accountContainerRef.current &&
        !accountContainerRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [accountMenuOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen]);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 768px)");
    const handleDesktopChange = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    if (desktopQuery.matches) setMobileOpen(false);
    desktopQuery.addEventListener("change", handleDesktopChange);
    return () => desktopQuery.removeEventListener("change", handleDesktopChange);
  }, []);

  useEffect(() => {
    if (!PRIMARY_STUDY_VIEW_IDS.has(activeView)) setMoreSectionsOpen(true);
  }, [activeView]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch {
      setLoggingOut(false);
    }
  }

  const initials = userName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const navItems = [
    {
      id: "overview",
      label: "Overview",
      icon: LayoutDashboard,
      badge: null,
    },
    {
      id: "analysis",
      label: "AI analysis",
      icon: Brain,
      badge: null,
    },
    {
      id: "visualizations",
      label: "Analysis Studio",
      icon: BarChart3,
      badge: null,
    },
    {
      id: "analysis-guide",
      label: "Analysis Studio Guide",
      icon: BookOpen,
      badge: null,
    },
    {
      id: "calculators",
      label: "Research Calculators",
      icon: Calculator,
      badge: null,
    },
    {
      id: "responses",
      label: "Responses",
      icon: ClipboardCheck,
      badge: totalResponses > 0 ? totalResponses : null,
    },
    {
      id: "collectors",
      label: "Data Collectors",
      icon: Users,
      badge: totalCollectors > 0 ? totalCollectors : null,
    },
    {
      id: "discussion",
      label: "Discussion & feedback",
      icon: MessageSquare,
      badge: totalComments > 0 ? totalComments : null,
    },
    {
      id: "settings",
      label: "Settings",
      icon: Settings,
      badge: null,
    },
  ];

  function renderNavItems(mobile = false) {
    const collapsed = !mobile && isCollapsed;
    const primaryItems = navItems.filter((item) => PRIMARY_STUDY_VIEW_IDS.has(item.id));
    const moreItems = navItems.filter((item) => !PRIMARY_STUDY_VIEW_IDS.has(item.id));
    const hasMoreActive = moreItems.some((item) => item.id === activeView);
    const moreSectionsId = mobile
      ? "study-more-sections-navigation-mobile"
      : "study-more-sections-navigation";

    function renderNavItem(item: (typeof navItems)[number]) {
      const isActive = activeView === item.id;
      const Icon = item.icon;

      return (
        <Link
          key={item.id}
          href={`/researcher/studies/${studyId}?view=${item.id}`}
          onClick={() => {
            if (mobile) setMobileOpen(false);
          }}
          title={collapsed ? item.label : undefined}
          className={cn(
            "group relative flex min-h-9 items-center rounded-xl px-3 py-2 text-xs font-medium transition-all",
            collapsed ? "justify-center px-2" : "justify-between gap-2.5",
            isActive
              ? "bg-emerald-500/10 text-emerald-900 font-semibold dark:text-emerald-300"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Icon
              className={cn(
                "h-4 w-4 shrink-0 transition-colors",
                isActive
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground group-hover:text-foreground"
              )}
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </div>

          {!collapsed && item.badge !== null && (
            <span
              className={cn(
                "shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-bold leading-none",
                isActive
                  ? "bg-emerald-600 text-white dark:bg-emerald-500"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {item.badge}
            </span>
          )}

          {collapsed && item.badge !== null && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[11px] font-bold text-white">
              {item.badge}
            </span>
          )}
        </Link>
      );
    }

    return (
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {!collapsed && (
          <p className="px-2 pb-1.5 pt-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground/80">
            Study Sections
          </p>
        )}
        {primaryItems.map(renderNavItem)}
        <button
          type="button"
          aria-expanded={moreSectionsOpen}
          aria-controls={moreSectionsId}
          aria-label={collapsed ? "More study sections" : undefined}
          title={collapsed ? "More study sections" : undefined}
          onClick={() => setMoreSectionsOpen((open) => !open)}
          className={cn(
            "group flex min-h-9 w-full items-center rounded-xl px-3 py-2 text-xs font-medium transition-all",
            collapsed ? "justify-center px-2" : "justify-between gap-2.5",
            hasMoreActive
              ? "bg-emerald-500/10 font-semibold text-emerald-900 dark:text-emerald-300"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <MoreHorizontal className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate">More study sections</span>}
          </span>
          {!collapsed && (
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 shrink-0 transition-transform",
                moreSectionsOpen && "rotate-180"
              )}
            />
          )}
        </button>
        <div id={moreSectionsId} hidden={!moreSectionsOpen} className="space-y-1">
          {moreItems.map(renderNavItem)}
        </div>
      </nav>
    );
  }

  function renderUserFooter(mobile = false) {
    const collapsed = !mobile && isCollapsed;

    return (
      <div ref={accountContainerRef} className={cn("relative z-50 shrink-0 rounded-xl border border-border/70 bg-card/40", collapsed ? "mx-1.5 mb-2.5 p-1.5" : "mx-3 mb-3 p-2")}>
        {accountMenuOpen && (
          <div
            role="menu"
            aria-label="Account options"
            className={cn(
              "absolute z-[100] rounded-md border border-border bg-card p-1.5 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-150",
              collapsed
                ? "left-full bottom-1 ml-2.5 w-52"
                : "bottom-full left-2 right-2 mb-2"
            )}
          >
            <div className="border-b border-border/60 px-3 py-2 mb-1">
              <p className="truncate text-xs font-bold text-foreground">{userName}</p>
              {userEmail && <p className="truncate text-[11px] text-muted-foreground">{userEmail}</p>}
            </div>
            <Link
              href="/researcher/settings"
              role="menuitem"
              onClick={() => setAccountMenuOpen(false)}
              className="flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Settings className="h-4 w-4 text-muted-foreground" />
              Settings
            </Link>
            <div className="my-1 border-t border-border/60" />
            <button
              role="menuitem"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Logging out..." : "Log out"}
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setAccountMenuOpen((open) => !open)}
          aria-expanded={accountMenuOpen}
          aria-label="Open account menu"
          title={collapsed ? userName : undefined}
          className={cn(
            "flex min-h-9 w-full items-center rounded-md px-2 py-1.5 text-left transition-colors hover:bg-muted/80",
            collapsed ? "justify-center" : "gap-2.5"
          )}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-700 text-[11px] font-bold text-white dark:bg-emerald-600">
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt=""
                width={28}
                height={28}
                unoptimized
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </div>
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-foreground">{userName}</p>
                {userEmail && <p className="truncate text-[11px] text-muted-foreground">{userEmail}</p>}
              </div>
              <ChevronUp
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform",
                  accountMenuOpen && "rotate-180"
                )}
              />
            </>
          )}
        </button>

        {!mobile && (
          <button
            onClick={toggleCollapse}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "mt-1 flex min-h-8 items-center rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted active:scale-[0.99] w-full",
              collapsed ? "justify-center" : "gap-2"
            )}
          >
            {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
            {!collapsed && <span className="text-[11px]">Collapse sidebar</span>}
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {/* ── DESKTOP STUDY SIDEBAR ── */}
      <aside
        className={cn(
          "relative hidden h-full shrink-0 flex-col md:flex rounded-2xl border border-border bg-card/70 shadow-xs z-30 select-none transition-[width] duration-200 ease-in-out",
          isCollapsed ? "w-16" : "w-60 xl:w-64"
        )}
      >
        {/* Top Header: Tinat Brand Logo */}
        <div
          className={cn(
            "mx-3 border-b border-border/60 py-3.5 flex items-center shrink-0",
            isCollapsed ? "px-0 justify-center h-14" : "px-1 h-14 justify-between"
          )}
        >
          <Link
            href="/researcher"
            className={cn(
              "flex items-center transition-opacity hover:opacity-80",
              isCollapsed ? "justify-center" : "gap-2"
            )}
          >
            <TinatLogo size={22} variant="color" />
            {!isCollapsed && (
              <span className="font-bold text-sm text-foreground tracking-tight">
                Tinat <span className="font-medium text-[11px] text-emerald-600 dark:text-emerald-400">Study</span>
              </span>
            )}
          </Link>
        </div>

        {/* Back Link to All Studies */}
        <div className={cn("mx-3 border-b border-border/60 py-2", isCollapsed && "mx-1.5 flex justify-center")}>
          <Link
            href="/researcher/studies"
            title={isCollapsed ? "Back to Studies" : undefined}
            className={cn(
              "flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors",
              isCollapsed && "justify-center px-2"
            )}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            {!isCollapsed && <span>Back to Studies</span>}
          </Link>
        </div>

        {/* Global Search inside Study Sidebar */}
        <div className={cn("shrink-0 pt-2.5", isCollapsed ? "px-2" : "px-3")}>
          <GlobalSearch variant="sidebar" collapsed={isCollapsed} />
        </div>

        {/* Study Context Card (Truncated title + status badge) */}
        {!isCollapsed && (
          <div className="mx-3 mt-2.5 rounded-xl border border-border/60 p-3 bg-muted/20">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 truncate">
                {category || "Health Study"}
              </span>
              <span
                className={cn(
                  "rounded-sm px-1.5 py-0.5 text-[11px] font-bold uppercase",
                  studyStatus === "ACTIVE"
                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : studyStatus === "COMPLETED"
                    ? "bg-muted text-muted-foreground"
                    : "bg-amber-500/10 text-amber-600"
                )}
              >
                {studyStatus}
              </span>
            </div>
            <p className="text-xs font-bold text-foreground leading-snug line-clamp-2" title={studyTitle}>
              {studyTitle}
            </p>
          </div>
        )}

        {/* Study Navigation Links */}
        {renderNavItems(false)}

        {/* User Footer */}
        {renderUserFooter(false)}
      </aside>

      {/* ── MOBILE TOP BAR & DRAWER ── */}
      <div className="md:hidden flex h-14 shrink-0 items-center justify-between px-3 border-b border-border bg-card/95 backdrop-blur-md sticky top-0 z-40 gap-2">
        <Link href="/researcher/studies" className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground min-w-0">
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate max-w-[120px] sm:max-w-[200px] font-semibold text-foreground">{studyTitle}</span>
        </Link>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={cn(
              "rounded-sm px-2 py-0.5 text-[11px] font-bold uppercase",
              studyStatus === "ACTIVE"
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : studyStatus === "COMPLETED"
                ? "bg-muted text-muted-foreground"
                : "bg-amber-500/10 text-amber-600"
            )}
          >
            {studyStatus}
          </span>
          <ThemeToggle />
          <DashboardNotificationBell />
          <button
            ref={menuButtonRef}
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-label="Open study menu"
            className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Study Navigation"
            className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border p-3">
              <div className="flex items-center gap-2">
                <TinatLogo size={22} variant="color" />
                <span className="font-bold text-sm text-foreground">Study Sections</span>
              </div>
              <button
                ref={closeButtonRef}
                onClick={() => setMobileOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-b border-border/60 p-3 bg-muted/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                {category || "Health Study"}
              </span>
              <p className="text-xs font-bold text-foreground mt-0.5 line-clamp-2">{studyTitle}</p>
            </div>

            {renderNavItems(true)}
            {renderUserFooter(true)}
          </div>
        </div>
      )}
    </>
  );
}
