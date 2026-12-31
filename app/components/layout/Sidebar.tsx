"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "../../../lib/utils";
import { TinatLogo } from "../ui/TinatLogo";
import { DashboardNotificationBell } from "./DashboardNotificationBell";
import { GlobalSearch } from "./GlobalSearch";
import { SidebarChatHistory } from "./SidebarChatHistory";
import {
  Menu,
  X,
  LogOut,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  UserRound,
  Wrench,
  ChartSpline,
  Gamepad2,
} from "lucide-react";

export type SidebarLink = {
  title: string;
  href: string;
  icon?: React.ReactNode;
};

interface SidebarProps {
  links: SidebarLink[];
  roleTitle: string;
  userId: string;
  userName: string;
  userEmail?: string;
  avatarUrl?: string | null;
  roleColor?: "participant" | "researcher" | "admin";
}

const RESEARCHER_TOOL_PATHS: string[] = [
  "/academy",
  "/ai",
  "/forms",
  "/ask",
  "/research-tools",
  "/researcher/games",
];

export function Sidebar({
  links,
  roleTitle,
  userId,
  userName,
  userEmail,
  avatarUrl,
  roleColor = "participant",
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const dashboardHref = roleColor === "admin" ? "/admin" : roleColor === "researcher" ? "/researcher" : "/participant";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const isResearchToolsRoute =
    roleColor === "researcher" &&
    RESEARCHER_TOOL_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  const [researchToolsOpen, setResearchToolsOpen] = useState(isResearchToolsRoute);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("tinat_sidebar_collapsed") === "true";
      setIsCollapsed(stored);
    } catch {
      // ignore
    }
  }, []);

  const toggleCollapse = () => {
    setIsAnimating(true);
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem("tinat_sidebar_collapsed", String(next));
      } catch {
        // ignore
      }
      return next;
    });
    setTimeout(() => {
      setIsAnimating(false);
    }, 250);
  };

  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  
  const roleColors = {
    participant: {
      badge: "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300",
      avatar: "bg-emerald-700 text-white dark:bg-emerald-600",
      active: "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200 font-semibold",
    },
    researcher: {
      badge: "bg-cyan-50 text-cyan-900 dark:bg-cyan-950/50 dark:text-cyan-300",
      avatar: "bg-cyan-800 text-white dark:bg-cyan-700",
      active: "bg-cyan-50 text-cyan-950 dark:bg-cyan-950/50 dark:text-cyan-200 font-semibold",
    },
    admin: {
      badge: "bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-300",
      avatar: "bg-rose-700 text-white dark:bg-rose-600",
      active: "bg-rose-50 text-rose-950 dark:bg-rose-950/50 dark:text-rose-200 font-semibold",
    },
  };
  const colors = roleColors[roleColor];
  const settingsHref =
    roleColor === "admin"
      ? "/admin/settings"
      : roleColor === "researcher"
        ? "/researcher/settings"
        : "/participant/settings";

  useEffect(() => {
    if (!mobileOpen) {
      returnFocusRef.current?.focus({ preventScroll: true });
      returnFocusRef.current = null;
      return;
    }

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMobileMenu();
        return;
      }
      if (event.key !== "Tab") return;

      const focusableElements = drawerRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (!focusableElements || focusableElements.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusableElements[0];
      const last = focusableElements[focusableElements.length - 1];
      const focusIsOutside = !drawerRef.current?.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || focusIsOutside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || focusIsOutside)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileOpen]);


  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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
    if (isResearchToolsRoute) setResearchToolsOpen(true);
  }, [isResearchToolsRoute]);

  function closeMobileMenu() {
    setMobileOpen(false);
  }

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

  function renderNavLink(link: SidebarLink, mobile: boolean) {
    const collapsed = !mobile && isCollapsed;
    const isExact = pathname === link.href;
    const isPrefix = link.href !== "/" && (pathname.startsWith(link.href + "/") || pathname.startsWith(link.href + "?"));
    const isFieldCollection = link.href === "/collector/dashboard" && (pathname === "/collector/dashboard" || pathname.startsWith("/collector/"));
    let isActive = isExact || isPrefix || isFieldCollection;

    if (!isExact && !isFieldCollection && links.some((l) => l.href !== link.href && (pathname === l.href || pathname.startsWith(l.href + "/")))) {
      isActive = false;
    }

    return (
      <Link
        key={link.href}
        href={link.href}
        title={collapsed ? link.title : undefined}
        onClick={() => {
          if (mobile) closeMobileMenu();
        }}
        className={cn(
          "group flex items-center rounded-xl px-3 py-2 text-sm font-medium transition-colors",
          mobile ? "min-h-11" : "min-h-9",
          collapsed ? "justify-center gap-0 px-2" : "gap-2.5",
          isActive
            ? colors.active
            : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
        )}
      >
        <span
          className={cn(
            "flex-shrink-0 w-5 h-5 [&>svg]:w-4 [&>svg]:h-4 flex items-center justify-center",
            isActive ? "" : "opacity-70 group-hover:opacity-100"
          )}
        >
          {link.icon}
        </span>
        {!collapsed && <span className="flex-1 truncate">{link.title}</span>}
        {!collapsed && (
          <ChevronRight className={cn("w-3.5 h-3.5 shrink-0 transition-opacity", isActive ? "opacity-60" : "opacity-0")} />
        )}
      </Link>
    );
  }

  function renderNavLinks(mobile = false) {
    const collapsed = !mobile && isCollapsed;
    const isResearcherToolLink = (link: SidebarLink) =>
      RESEARCHER_TOOL_PATHS.some(
        (path) => link.href === path || link.href.startsWith(`${path}/`)
      );
    const researcherTools = [
      ...links.filter(isResearcherToolLink),
      { title: "Graph Builder", href: "/research-tools/graph-builder", icon: <ChartSpline /> },
      { title: "Live Games", href: "/researcher/games", icon: <Gamepad2 /> },
    ];
    const primaryLinks = links.filter((link) => !isResearcherToolLink(link));
    const toolsNavigationId = mobile
      ? "researcher-tools-navigation-mobile"
      : "researcher-tools-navigation";

    return (
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
        {(roleColor === "researcher" ? primaryLinks : links).map((link) =>
          renderNavLink(link, mobile)
        )}
        {roleColor === "researcher" && researcherTools.length > 0 && (
          <>
            <div className="mx-1.5 my-2.5 border-t border-border/70" />
            <button
              type="button"
              aria-expanded={researchToolsOpen}
              aria-controls={toolsNavigationId}
              aria-label={collapsed ? "Research tools" : undefined}
              title={collapsed ? "Research tools" : undefined}
              onClick={() => setResearchToolsOpen((open) => !open)}
              className={cn(
                "flex min-h-9 w-full items-center rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground",
                collapsed ? "justify-center px-2" : "gap-2.5"
              )}
            >
              <Wrench className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="flex-1 text-left">Research tools</span>}
              {!collapsed && (
                <ChevronDown
                  className={cn("h-3.5 w-3.5 shrink-0 transition-transform", researchToolsOpen && "rotate-180")}
                />
              )}
            </button>
            <div id={toolsNavigationId} hidden={!researchToolsOpen} className="space-y-1">
              {researcherTools.map((link) => renderNavLink(link, mobile))}
            </div>
          </>
        )}
        {roleColor === "researcher" &&
          !collapsed &&
          (pathname === "/ai" || pathname.startsWith("/ai/")) && (
            <SidebarChatHistory onNavigate={mobile ? closeMobileMenu : undefined} />
          )}
      </nav>
    );
  }

  function renderUserFooter(mobile = false) {
    const collapsed = !mobile && isCollapsed;
    
    return (
    <div className={cn("relative z-50 shrink-0", collapsed ? "mx-1.5 mb-2.5 rounded-xl border border-border/70 p-1.5" : "mx-3 mb-3 rounded-xl border border-border/70 p-2")}>
      {accountMenuOpen && (
        <div
          role="menu"
          aria-label="Account menu"
          className={cn(
            "absolute bottom-full z-[100] mb-2 min-w-52 rounded-lg border border-border bg-card p-1.5 shadow-2xl",
            collapsed ? "left-full ml-2" : "inset-x-2"
          )}
        >
          <div className="border-b border-border px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-foreground">{userName}</p>
            {userEmail && <p className="truncate text-xs text-muted-foreground">{userEmail}</p>}
          </div>
          <Link
            href={`/profile/${userId}`}
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false);
              if (mobile) closeMobileMenu();
            }}
            className="flex min-h-9 items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
          >
            <UserRound className="h-4 w-4 text-muted-foreground" />
            View profile
          </Link>
          <Link
            href={settingsHref}
            role="menuitem"
            onClick={() => {
              setAccountMenuOpen(false);
              if (mobile) closeMobileMenu();
            }}
            className="flex min-h-9 items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-muted"
          >
            <Settings className="h-4 w-4 text-muted-foreground" />
            Settings
          </Link>
          <div className="my-1 border-t border-border" />
          <button
            role="menuitem"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-60"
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
        aria-haspopup="menu"
        aria-label="Open account menu"
        title={collapsed ? userName : undefined}
        className={cn(
          "flex min-h-10 w-full items-center rounded-md px-2 py-2 text-left transition-colors hover:bg-muted/80",
          collapsed ? "justify-center" : "gap-2.5"
        )}
      >
        <div
          className={cn(
            "flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold",
            !avatarUrl && colors.avatar
          )}
        >
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt=""
              width={32}
              height={32}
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
              <p className="truncate text-sm font-semibold text-foreground">{userName}</p>
              {userEmail && <p className="truncate text-xs text-muted-foreground">{userEmail}</p>}
            </div>
            <ChevronUp className={cn("h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform", accountMenuOpen && "rotate-180")} />
          </>
        )}
      </button>
      
      {!mobile && (
        <button
          onClick={toggleCollapse}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex min-h-9 items-center rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted active:scale-[0.99] w-full",
            collapsed ? "justify-center" : "gap-2.5"
          )}
        >
          {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          {!collapsed && <span>Collapse</span>}
        </button>
      )}
    </div>
    );
  }

  function renderSidebarHeader(mobile = false) {
    const collapsed = !mobile && isCollapsed;
    
    return (
    <div className={cn("mx-3 border-b border-border/60 py-3.5 flex items-center shrink-0", collapsed ? "px-0 justify-center h-16" : "px-1 h-16")}>
      <Link href={dashboardHref} className={cn("flex items-center transition-opacity hover:opacity-80", collapsed ? "justify-center" : "gap-2.5")}>
        <TinatLogo size={22} variant="color" />
        {!collapsed && (
          <div>
            <p className="text-sm font-bold text-foreground leading-tight">Tinat</p>
            <span
              className={cn(
                "mt-0.5 inline-flex rounded px-1.5 py-0.5 text-xs font-semibold",
                colors.badge
              )}
            >
              {roleTitle}
            </span>
          </div>
        )}
      </Link>
    </div>
    );
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        suppressHydrationWarning
        onTransitionEnd={() => setIsAnimating(false)}
        className={cn(
          "relative z-30 hidden h-full shrink-0 flex-col md:flex rounded-2xl border border-border bg-card/70 shadow-xs",
          isAnimating && "transition-[width] duration-200 ease-out",
          isCollapsed ? "w-16" : "w-60"
        )}
      >
        {renderSidebarHeader()}
        <div className={cn("shrink-0 pt-3 pb-1", isCollapsed ? "px-2" : "px-3")}>
          <GlobalSearch variant="sidebar" collapsed={isCollapsed} />
        </div>
        {renderNavLinks()}
        {renderUserFooter()}
      </aside>

      {/* Mobile Top Bar */}
      <div className="md:hidden flex h-14 shrink-0 items-center justify-between px-3.5 border-b border-border bg-card/95 backdrop-blur-md sticky top-0 z-40">
        <Link href={dashboardHref} className="flex items-center gap-2 min-w-0">
          <TinatLogo size={22} variant="color" />
          <span className="font-semibold text-sm text-foreground truncate">
            Tinat <span className={cn("font-medium text-xs px-1.5 py-0.5 rounded", colors.badge)}>{roleTitle}</span>
          </span>
        </Link>
        <div className="flex items-center gap-1.5 shrink-0">
          <GlobalSearch />
          <DashboardNotificationBell />
          <button
            ref={menuButtonRef}
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="dashboard-mobile-navigation"
            className="flex h-10 w-10 items-center justify-center rounded-md transition-colors hover:bg-muted active:scale-95 text-foreground"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            onClick={closeMobileMenu}
          />
          {/* Drawer */}
          <div
            id="dashboard-mobile-navigation"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${roleTitle} navigation`}
            className="relative flex h-full w-64 max-w-[85vw] flex-col border-r border-border bg-card shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border p-3.5">
              <Link href={dashboardHref} className="flex items-center gap-2">
                <TinatLogo size={22} variant="color" />
                <span className="font-bold text-foreground text-sm">Tinat</span>
              </Link>
              <button
                ref={closeButtonRef}
                onClick={closeMobileMenu}
                aria-label="Close menu"
                className="flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-muted active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavLinks(true)}
            {renderUserFooter(true)}
          </div>
        </div>
      )}
    </>
  );
}
