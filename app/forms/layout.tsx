import type { Metadata } from "next";
import { DashboardTopNav } from "../components/layout/DashboardTopNav";
import { ReactNode } from "react";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Sidebar } from "../components/layout/Sidebar";
import { getLinksForUser } from "../components/layout/navLinks";
import { checkIsUserCollector } from "@/lib/collector/status";

export const metadata: Metadata = {
  title: "Forms | Tinat",
  description: "Create and manage Tinat research forms.",
};

export default async function FormsLayout({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login?redirect=/forms");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true, name: true, email: true, avatarUrl: true },
  });

  if (!user) {
    redirect("/login");
  }

  const isCollector = user.role === "PARTICIPANT" ? await checkIsUserCollector(user.id) : false;
  const links = getLinksForUser({ ...user, isCollector });

  let roleTitle = "Participant";
  let roleColor: "participant" | "researcher" | "admin" = "participant";

  if (user.role === "RESEARCHER") {
    roleTitle = "Researcher";
    roleColor = "researcher";
  } else if (user.role === "ADMIN") {
    roleTitle = "Admin";
    roleColor = "admin";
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
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] bg-muted/10 flex flex-col">
        <DashboardTopNav />
        <div className="mx-auto w-full max-w-[1600px] flex-1 min-w-0 flex flex-col">
          {children}
        </div>
      </main>
    </div>
  );
}
