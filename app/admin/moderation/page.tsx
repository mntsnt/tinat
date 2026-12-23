import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { AdminModerationList } from "./AdminModerationList";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { PageShell } from "@/app/components/ui/PageShell";

export default async function AdminModerationPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
  });
  if (!user || user.role !== "ADMIN") redirect("/dashboard");

  const reports = await prisma.moderationReport.findMany({
    orderBy: [{ status: "asc" }, { deadline: "asc" }],
    include: {
      reporter: {
        select: { id: true, name: true, email: true },
      },
      study: {
        select: { id: true, title: true, status: true },
      },
    },
  });

  const now = new Date();
  const openCount = reports.filter((r) => r.status === "OPEN").length;
  const overdueCount = reports.filter(
    (r) => (r.status === "OPEN" || r.status === "INVESTIGATING") && new Date(r.deadline) < now
  ).length;
  const resolvedCount = reports.filter((r) => r.status === "RESOLVED").length;

  return (
    <PageShell className="space-y-5">
      <PageHeader
        eyebrow="Administration"
        title="Moderation"
        description="Participant and community reports under the 7-day governance SLA."
      />

      {/* SLA Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-md border border-border bg-card space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Open Reports</span>
            <Clock className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-foreground">{openCount}</div>
          <p className="text-xs text-muted-foreground">Awaiting moderator triage</p>
        </div>

        <div className="p-5 rounded-md border border-destructive/30 bg-destructive/5 space-y-1">
          <div className="flex items-center justify-between text-xs text-destructive font-medium">
            <span>SLA Overdue (&gt; 7 Days)</span>
            <AlertTriangle className="w-4 h-4 text-destructive" />
          </div>
          <div className="text-2xl font-bold text-destructive">{overdueCount}</div>
          <p className="text-xs text-destructive/80">Exceeded 7-day resolution window</p>
        </div>

        <div className="p-5 rounded-md border border-emerald-500/30 bg-emerald-500/5 space-y-1">
          <div className="flex items-center justify-between text-xs text-emerald-600 font-medium">
            <span>Resolved</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600">{resolvedCount}</div>
          <p className="text-xs text-muted-foreground">Actioned and documented</p>
        </div>
      </div>

      {/* Moderation List Client Component */}
      <AdminModerationList initialReports={reports as any} />
    </PageShell>
  );
}
