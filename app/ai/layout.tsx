import type { Metadata } from "next";
import { ReactNode } from "react";
import { getSession } from "../../lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "../../lib/prisma";
import { getLinksForUser } from "../components/layout/navLinks";
import { ResearcherLayoutShell } from "../researcher/ResearcherLayoutShell";

export const metadata: Metadata = {
  title: "Tinat AI",
  description: "Research-focused AI assistant inside your Tinat workspace.",
};

export default async function AILayout({ children }: { children: ReactNode }) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true, name: true, email: true, avatarUrl: true, isVerified: true },
  });

  if (user?.role === "ADMIN") {
    redirect("/admin/ai");
  }

  if (!user || user.role !== "RESEARCHER") {
    redirect("/dashboard");
  }

  if (!user.isVerified) {
    redirect(`/verify-email?email=${encodeURIComponent(user.email)}`);
  }

  const links = getLinksForUser(user);

  return (
    <ResearcherLayoutShell
      links={links}
      userId={user.id}
      userName={user.name}
      userEmail={user.email}
      avatarUrl={user.avatarUrl}
    >
      {children}
    </ResearcherLayoutShell>
  );
}
