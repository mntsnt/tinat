import { redirect } from "next/navigation";
import { Building } from "lucide-react";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AdminEthicsBoardClient } from "./AdminEthicsBoardClient";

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
    <div className="w-full px-4 py-5 md:px-6 md:py-6 space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <div className="p-2 rounded-sm bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Building className="w-5 h-5" />
          </div>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Institutional Oversight
          </span>
        </div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Ethics Advisory Board Governance
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage appointed external research ethics board members and publish official board resolutions.
        </p>
      </div>

      <AdminEthicsBoardClient
        initialMembers={members}
        initialDecisions={decisions}
      />
    </div>
  );
}
