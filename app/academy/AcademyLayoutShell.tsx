"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { Sidebar, type SidebarLink } from "../components/layout/Sidebar";
import { DashboardTopNav } from "../components/layout/DashboardTopNav";
import { TinatLogo } from "../components/ui/TinatLogo";
import { ThemeToggle } from "../components/ThemeToggle";

type AcademyLayoutShellProps = {
  children: ReactNode;
  links: SidebarLink[];
  roleTitle: string;
  roleColor: "participant" | "researcher" | "admin";
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  } | null;
};

export function AcademyLayoutShell({
  children,
  links,
  roleTitle,
  roleColor,
  user,
}: AcademyLayoutShellProps) {
  if (!user) {
    return (
      <div className="min-h-[100dvh] flex flex-col bg-background">
        <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Link href="/" className="inline-flex items-center gap-2">
                <TinatLogo size={22} showText variant="color" />
              </Link>
              <span className="hidden text-border sm:inline">/</span>
              <Link
                href="/academy"
                className="hidden text-sm font-semibold text-foreground hover:text-emerald-600 transition-colors sm:inline"
              >
                Academy
              </Link>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
              <ThemeToggle />
              <Link
                href="/login?redirect=%2Facademy"
                className="rounded-lg border border-border px-2 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors sm:px-3"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-700 px-2 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors sm:px-3"
              >
                <span className="sm:hidden">Join</span>
                <span className="hidden sm:inline">Create account</span>
              </Link>
            </div>
          </div>
        </header>
        <div className="mx-auto w-full max-w-[1600px] flex-1 min-w-0 flex flex-col">
          {children}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] flex flex-col md:flex-row overflow-hidden bg-background md:p-3 md:gap-3">
      <Sidebar
        links={links}
        roleTitle={roleTitle}
        userId={user.id}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
        roleColor={roleColor}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/10 md:rounded-2xl md:border md:border-border/70 md:bg-card/20">
        <DashboardTopNav />
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] flex flex-col">
          <div className="mx-auto min-h-0 w-full max-w-[1600px] min-w-0 flex-1 flex flex-col">{children}</div>
        </main>
      </div>
    </div>
  );
}
