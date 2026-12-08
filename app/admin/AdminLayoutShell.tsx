"use client";

import { DashboardTopNav } from "../components/layout/DashboardTopNav";
import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "../components/layout/Sidebar";
import type { SidebarLink } from "../components/layout/Sidebar";

type AdminLayoutShellProps = {
  children: ReactNode;
  links: SidebarLink[];
  user: {
    id: string;
    name: string;
    email: string;
    avatarUrl: string | null;
  };
};

export function AdminLayoutShell({ children, links, user }: AdminLayoutShellProps) {
  const pathname = usePathname();
  const isCommunityChat = pathname === "/admin/community";
  const isAiChat = pathname?.startsWith("/admin/ai") ?? false;
  const isSettings = pathname?.startsWith("/admin/settings") ?? false;
  const isGeographic = pathname?.startsWith("/admin/geographic") ?? false;
  const isFixedLayout = isCommunityChat || isSettings || isAiChat || isGeographic;

  return (
    <div className="fixed inset-0 h-[100dvh] max-h-[100dvh] flex flex-col md:flex-row overflow-hidden bg-background">
      <Sidebar
        links={links}
        roleTitle="System Admin"
        userId={user.id}
        userName={user.name}
        userEmail={user.email}
        avatarUrl={user.avatarUrl}
        roleColor="admin"
      />
      <main
        className={`relative z-0 min-h-0 min-w-0 flex-1 bg-muted/10 ${
          isFixedLayout ? "overflow-hidden" : "overflow-y-auto [scrollbar-gutter:stable]"
        } flex flex-col`}
      >
        <DashboardTopNav />
        <div className={`mx-auto w-full max-w-[1600px] flex-1 min-w-0 flex flex-col ${isFixedLayout ? "min-h-0 overflow-hidden" : ""}`}>
          {children}
        </div>
      </main>
    </div>
  );
}
