"use client";

import Link from "next/link";
import { cn } from "../../../lib/utils";
import { usePathname } from "next/navigation";
import LogoutButton from "../LogoutButton";
import { ThemeToggle } from "../ThemeToggle";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink, Menu, X } from "lucide-react";
import { TinatLogo } from "../ui/TinatLogo";

export type NavSubItem = {
  title: string;
  description?: string;
  href: string;
  external?: boolean;
};

export type NavItem =
  | {
      title: string;
      href: string;
      items?: never;
    }
  | {
      title: string;
      href?: never;
      items: NavSubItem[];
    };

interface NavContentProps {
  user: { name: string; role: string } | null;
  links: NavItem[];
}

export default function NavContent({ user, links }: NavContentProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const homeHref = user
    ? user.role === "ADMIN"
      ? "/admin"
      : user.role === "RESEARCHER"
        ? "/researcher"
        : "/participant"
    : "/";

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-border/60 bg-background/70 backdrop-blur-md transition-colors duration-300">
      <div
        ref={navRef}
        className="relative mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
      >
        {/* Logo */}
        <Link
          href={homeHref}
          className="flex items-center gap-2 shrink-0 transition-transform hover:scale-105"
        >
          <TinatLogo size={22} showText variant="color" />
        </Link>

        {/* Desktop Nav Links */}
        <div className="hidden lg:flex flex-1 items-center justify-center gap-0.5 xl:flex-none xl:absolute xl:left-1/2 xl:-translate-x-1/2">
          {links.map((item) => {
            if (item.items) {
              const isOpen = openDropdown === item.title;
              return (
                <div
                  key={item.title}
                  className="relative"
                  onMouseEnter={() => setOpenDropdown(item.title)}
                  onMouseLeave={() => setOpenDropdown((cur) => (cur === item.title ? null : cur))}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => setOpenDropdown((cur) => (cur === item.title ? null : item.title))}
                    className={cn(
                      "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer",
                      isOpen
                        ? "bg-muted text-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    )}
                  >
                    <span>{item.title}</span>
                    <ChevronDown
                      className={cn("h-3.5 w-3.5 transition-transform duration-150", isOpen && "rotate-180")}
                    />
                  </button>

                  {isOpen && (
                    <div className="absolute left-1/2 top-full -translate-x-1/2 pt-2 z-50">
                      <div
                        role="menu"
                        className="w-64 rounded-md border border-border bg-popover/95 backdrop-blur-md p-1.5 shadow-lg animate-in fade-in-0 zoom-in-95 duration-150"
                      >
                        {item.items.map((sub) => {
                          const content = (
                            <div className="flex items-start justify-between gap-2 rounded-sm px-2.5 py-2 hover:bg-muted/80 transition-colors">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground leading-tight">
                                  {sub.title}
                                </p>
                                {sub.description && (
                                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                                    {sub.description}
                                  </p>
                                )}
                              </div>
                              {sub.external && (
                                <ExternalLink className="h-3 w-3 text-muted-foreground shrink-0 mt-0.5" />
                              )}
                            </div>
                          );

                          if (sub.external) {
                            return (
                              <a
                                key={sub.href}
                                href={sub.href}
                                target={sub.href.startsWith("http") ? "_blank" : undefined}
                                rel={sub.href.startsWith("http") ? "noopener noreferrer" : undefined}
                                role="menuitem"
                                onClick={() => setOpenDropdown(null)}
                                className="block"
                              >
                                {content}
                              </a>
                            );
                          }

                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              role="menuitem"
                              onClick={() => setOpenDropdown(null)}
                              className="block"
                            >
                              {content}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "px-2.5 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap",
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                {item.title}
              </Link>
            );
          })}
        </div>

        {/* Desktop Right */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-2 border-l border-border pl-3 ml-1">
              <Link
                href={homeHref}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              >
                Dashboard
              </Link>
              <span className="text-sm font-medium text-foreground max-w-[120px] truncate">{user.name}</span>
              <LogoutButton />
            </div>
          ) : (
            <div className="flex items-center gap-2 border-l border-border pl-3 ml-1">
              <Link
                href="/login"
                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-1.5 rounded-md hover:bg-muted/60 whitespace-nowrap"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-sm font-medium bg-primary text-primary-foreground px-3 py-1.5 rounded-md hover:bg-primary/90 transition-colors whitespace-nowrap"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>

        {/* Mobile / Tablet Right */}
        <div className="flex lg:hidden items-center gap-2 ml-auto">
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

      {/* Mobile / Tablet Dropdown */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-border bg-background/95 backdrop-blur-md px-4 py-3 space-y-1 max-h-[calc(100dvh-3.5rem)] overflow-y-auto">
          {links.map((item) => {
            if (item.items) {
              return (
                <div key={item.title} className="pt-2 mt-1 border-t border-border/60 first:border-t-0 first:pt-0">
                  <p className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {item.title}
                  </p>
                  <div className="space-y-0.5">
                    {item.items.map((sub) =>
                      sub.external ? (
                        <a
                          key={sub.href}
                          href={sub.href}
                          target={sub.href.startsWith("http") ? "_blank" : undefined}
                          rel={sub.href.startsWith("http") ? "noopener noreferrer" : undefined}
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                        >
                          <span>{sub.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 opacity-70" />
                        </a>
                      ) : (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setMobileOpen(false)}
                          className="block px-3 py-2 rounded-md text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
                        >
                          {sub.title}
                        </Link>
                      )
                    )}
                  </div>
                </div>
              );
            }

            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "block px-3 py-2 rounded-md text-sm font-medium transition-colors",
                  isActive
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}
              >
                {item.title}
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
                <span className="text-sm font-medium text-foreground max-w-[120px] truncate">{user.name}</span>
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
