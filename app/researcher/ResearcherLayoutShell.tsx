"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarLink } from "../components/layout/Sidebar";
import { DashboardTopNav } from "../components/layout/DashboardTopNav";

interface ResearcherLayoutShellProps {
  children: ReactNode;
  links: SidebarLink[];
  userId: string;
  userName: string;
  userEmail: string;
  avatarUrl?: string | null;
}

export function ResearcherLayoutShell({
  children,
  links,
  userId,
  userName,
  userEmail,
  avatarUrl,
}: ResearcherLayoutShellProps) {
  const pathname = usePathname();

  // When routed to a study detail page (/researcher/studies/[id]), replace the main dashboard sidebar with the study's dedicated StudyDetailSidebar
  const isStudyDetailPage =
    pathname.startsWith("/researcher/studies/") &&
    pathname !== "/researcher/studies" &&
    pathname !== "/researcher/studies/new";

  const isSettings = pathname === "/researcher/settings";
  const isGraphBuilder = pathname === "/research-tools/graph-builder";
  const isAiPage = pathname === "/ai" || pathname.startsWith("/ai/");

  if (isStudyDetailPage) {
    return (
      <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] overflow-hidden bg-background">
        {children}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] flex flex-col md:flex-row overflow-hidden bg-background md:p-3 md:gap-3">
      <Sidebar
        links={links}
        roleTitle="Researcher"
        userId={userId}
        userName={userName}
        userEmail={userEmail}
        avatarUrl={avatarUrl}
        roleColor="researcher"
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/10 md:rounded-2xl md:border md:border-border/70 md:bg-card/20">
        <DashboardTopNav />
        <main
          id="main-content"
          className={`min-h-0 min-w-0 flex-1 ${
            isSettings || isAiPage
              ? "overflow-hidden"
              : isGraphBuilder
                ? "overflow-y-auto lg:overflow-hidden"
                : "overflow-y-auto [scrollbar-gutter:stable]"
          } flex flex-col`}
        >
          <div
            className={`mx-auto w-full flex-1 min-w-0 flex flex-col ${
              isGraphBuilder || isAiPage ? "max-w-none lg:min-h-0 lg:overflow-hidden" : "max-w-[1600px]"
            } ${isSettings || isAiPage ? "min-h-0 overflow-hidden" : ""}`}
          >
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
