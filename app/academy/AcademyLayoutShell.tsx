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
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <Link href="/" className="inline-flex items-center gap-2">
                <TinatLogo size={26} showText variant="color" />
              </Link>
              <span className="text-border">/</span>
              <Link
                href="/academy"
                className="text-sm font-semibold text-foreground hover:text-emerald-600 transition-colors"
              >
                Academy
              </Link>
            </div>
            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <Link
                href="/login?redirect=%2Facademy"
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
              >
                Create account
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
    <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] flex flex-col md:flex-row overflow-hidden bg-background">
      <Sidebar
        links={links}
        roleTitle={roleTitle}
        userId={user.id}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
        roleColor={roleColor}
      />
      <main className="min-h-0 min-w-0 flex-1 bg-muted/10 overflow-y-auto [scrollbar-gutter:stable] flex flex-col">
        <DashboardTopNav />
        <div className="mx-auto min-h-0 w-full max-w-[1600px] min-w-0 flex-1 flex flex-col">{children}</div>
      </main>
    </div>
  );
}
