import { redirect } from "next/navigation";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";
import { Card, CardContent } from "../../components/ui/Card";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { ListTree } from "lucide-react";

export default async function AdminLogsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const admin = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true },
  });

  if (!admin || admin.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const logs = await prisma.activityLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100, // Limit to recent 100 logs
    include: {
      user: {
        select: {
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Activity Logs"
        description={`Latest ${logs.length} recorded platform events.`}
      />

      {logs.length === 0 ? (
        <EmptyState
          icon={ListTree}
          title="No logs found"
          description="There is no recent activity on the platform."
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground font-semibold border-b border-border">
                <tr>
                  <th scope="col" className="px-6 py-4">Time</th>
                  <th scope="col" className="px-6 py-4">User</th>
                  <th scope="col" className="px-6 py-4">Role</th>
                  <th scope="col" className="px-6 py-4">Action</th>
                  <th scope="col" className="px-6 py-4">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-muted/50/50 transition-colors">
                    <td className="px-6 py-4 align-top text-muted-foreground whitespace-nowrap text-xs">
                      {log.createdAt.toLocaleString("en-US", { 
                        month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" 
                      })}
                    </td>
                    <td className="px-6 py-4 align-top">
                      <div className="font-medium text-foreground">{log.user?.name || "Unknown"}</div>
                      <div className="text-xs text-muted-foreground">{log.user?.email || ""}</div>
                    </td>
                    <td className="px-6 py-4 align-top">
                      <span className="text-xs font-semibold px-2 py-1 rounded bg-muted">
                        {log.user?.role || "N/A"}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-top">
                      <span className="font-medium text-foreground capitalize">
                        {log.action.replace(/_/g, ' ').toLowerCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 align-top text-muted-foreground">
                      {log.description || "-"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PageShell>
  );
}
