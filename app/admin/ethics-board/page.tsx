import { redirect } from "next/navigation";
import { Building } from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminEthicsBoardClient } from "./AdminEthicsBoardClient";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";

export default async function AdminEthicsBoardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });
  if (!user || user.role !== "ADMIN") redirect("/dashboard");

  let members: Awaited<ReturnType<typeof prisma.ethicsBoardMember.findMany>> = [];
  let decisions: Awaited<ReturnType<typeof prisma.ethicsBoardDecision.findMany>> = [];

  try {
    [members, decisions] = await Promise.all([
      prisma.ethicsBoardMember.findMany({ orderBy: { appointedAt: "asc" } }),
      prisma.ethicsBoardDecision.findMany({ orderBy: { publishedAt: "desc" } }),
    ]);
  } catch (error) {
    console.error("Failed to fetch Ethics Advisory Board data:", error);
  }

  return (
    <PageShell className="space-y-6">
      <PageHeader
        eyebrow={
          <span className="flex items-center gap-1.5">
            <Building className="h-3.5 w-3.5" />
            Institutional oversight
          </span>
        }
        title="Ethics Advisory Board Governance"
        description="Manage appointed external research ethics board members and publish official board resolutions."
      />

      <AdminEthicsBoardClient
        initialMembers={members}
        initialDecisions={decisions}
      />
    </PageShell>
  );
}
