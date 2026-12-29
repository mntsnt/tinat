"use client";

import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarLink } from "../components/layout/Sidebar";
import { DashboardTopNav } from "../components/layout/DashboardTopNav";
import type { ReactNode } from "react";

type CollectorLayoutShellProps = {
  children: ReactNode;
  links: SidebarLink[];
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
};

export function CollectorLayoutShell({ children, links, user }: CollectorLayoutShellProps) {
  return (
    <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] flex flex-col md:flex-row overflow-hidden bg-background md:p-3 md:gap-3">
      <Sidebar
        links={links}
        roleTitle="Data Collector"
        userId={user.id}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
        roleColor="participant"
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/10 md:rounded-2xl md:border md:border-border/70 md:bg-card/20">
        <DashboardTopNav />
        <main id="main-content" className="min-h-0 min-w-0 flex-1 flex flex-col overflow-y-auto [scrollbar-gutter:stable]">
          <div className="mx-auto w-full max-w-[1600px] min-h-0 flex-1 min-w-0 flex flex-col">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
