"use client";

import Link from "next/link";
import { cn } from "../../../lib/utils";
import { usePathname } from "next/navigation";
import LogoutButton from "../LogoutButton";
import { ThemeToggle } from "../ThemeToggle";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { TinatLogo } from "../ui/TinatLogo";

type NavLink = {
  title: string;
  href: string;
};

interface NavContentProps {
  user: { name: string; role: string } | null;
  links: NavLink[];
}

export default function NavContent({ user, links }: NavContentProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const isLanding = pathname === "/";

  useEffect(() => {
    const handleScroll = (event?: Event) => {
      const target = event?.target;
      const targetScrollTop =
        target && target !== document && target !== window && "scrollTop" in target
          ? Number((target as HTMLElement).scrollTop) || 0
          : 0;
      const scrollTop = Math.max(
        window.scrollY || 0,
        document.documentElement.scrollTop || 0,
        document.body.scrollTop || 0,
        targetScrollTop
      );
      setScrolled(scrollTop > 12);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", handleScroll, { capture: true });
  }, []);

  const homeHref = user
    ? user.role === "ADMIN"
      ? "/admin"
      : user.role === "RESEARCHER"
        ? "/researcher"
        : "/participant"
    : "/";

  return (
    <nav
      className={cn(
        "sticky top-0 z-50 w-full px-3 pt-2.5 pb-2 sm:px-6 sm:pt-3 lg:px-8 pointer-events-none transition-colors duration-300",
        isLanding && !scrolled && !mobileOpen
          ? "bg-emerald-50/60 dark:bg-emerald-950/20"
          : "bg-transparent"
      )}
    >
      <div
        className={cn(
          "pointer-events-auto relative mx-auto flex h-[54px] max-w-7xl items-center justify-between gap-4 rounded-[14px] border px-4 sm:px-5 transition-all duration-300",
          scrolled || mobileOpen
            ? "border-border bg-background/95 backdrop-blur-md shadow-md shadow-black/[0.06]"
            : "border-border/80 bg-background/85 backdrop-blur-md shadow-xs"
        )}
      >
        {/* Logo */}
        <Link
          href={homeHref}
          className="flex items-center gap-2 shrink-0 transition-transform hover:scale-105"
        >
          <TinatLogo size={22} showText variant="color" />
        </Link>

        {/* Desktop Nav Links (True viewport-centered on lg+, balanced on md) */}
        <div className="hidden md:flex items-center gap-1 lg:absolute lg:left-1/2 lg:-translate-x-1/2">
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap",
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                {link.title}
              </Link>
            );
          })}
        </div>

        {/* Desktop Right */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-2 border-l border-border pl-3 ml-1">
              <Link
                href={homeHref}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              >
                Dashboard
              </Link>
              <span className="text-sm font-medium text-foreground">{user.name}</span>
              <LogoutButton />
            </div>
          ) : (
            <div className="flex items-center gap-2 border-l border-border pl-3 ml-1">
              <Link
                href="/login"
                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-md hover:bg-muted/60"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-sm font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:bg-primary/90 transition-colors"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Right */}
        <div className="flex md:hidden items-center gap-2 ml-auto">
          <ThemeToggle />
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-md hover:bg-muted transition-colors text-foreground"
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="pointer-events-auto md:hidden mx-auto max-w-7xl mt-2 rounded-[14px] border border-border bg-background/95 backdrop-blur-md px-4 py-3 space-y-1 shadow-md">
          {links.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "block px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                {link.title}
              </Link>
            );
          })}
          {user ? (
            <div className="pt-2 mt-2 border-t border-border space-y-2">
              <Link
                href={homeHref}
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-semibold bg-primary/10 text-primary hover:bg-primary/20 transition-colors text-center"
              >
                Go to Dashboard
              </Link>
              <div className="flex items-center justify-between px-3">
                <span className="text-sm font-medium text-foreground">{user.name}</span>
                <LogoutButton />
              </div>
            </div>
          ) : (
            <div className="pt-2 mt-2 border-t border-border space-y-1">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2 rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 text-center"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
