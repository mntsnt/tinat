import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Database,
  Mail,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import { getPlatformActivityTimeline } from "../../lib/admin/activity";
import { getGeographicDistribution } from "../../lib/admin/geographic";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/Card";
import { AdminCharts } from "./AdminCharts";

function isAnyKeySet(...keys: string[]) {
  return keys.some((key) => Boolean(process.env[key]));
}

async function safeQuery<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    console.error("Admin dashboard query failed (using safe fallback):", error);
    return fallback;
  }
}

export default async function AdminDashboard() {
  const session = await getSession();
  if (!session) redirect("/login");

  const admin = await safeQuery(
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true },
    }),
    null
  );
  if (!admin || admin.role !== "ADMIN") redirect("/dashboard");

  const now = new Date();
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const [
    databaseHealth,
    totalUsers,
    participantCount,
    researcherCount,
    totalStudies,
    activeStudies,
    totalResponses,
    responsesToday,
    pendingVerifications,
    openModerationReports,
    overdueModerationReports,
    failedPayments,
    recentLogs,
    activityTimeline,
    geographicSnapshot,
  ] = await Promise.all([
    (async () => {
      const startedAt = process.hrtime.bigint();
      try {
        await prisma.$queryRaw`SELECT 1`;
        return {
          status: "online" as const,
          latencyMs: Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000),
        };
      } catch (error) {
        console.error("Admin dashboard database health check failed:", error);
        return { status: "offline" as const, latencyMs: null };
      }
    })(),
    safeQuery(prisma.user.count(), 0),
    safeQuery(prisma.user.count({ where: { role: "PARTICIPANT" } }), 0),
    safeQuery(prisma.user.count({ where: { role: "RESEARCHER" } }), 0),
    safeQuery(prisma.study.count({ where: NON_FORM_STUDY_WHERE }), 0),
    safeQuery(prisma.study.count({ where: { status: "ACTIVE", ...NON_FORM_STUDY_WHERE } }), 0),
    safeQuery(prisma.response.count({ where: { study: NON_FORM_STUDY_WHERE } }), 0),
    safeQuery(prisma.response.count({ where: { submittedAt: { gte: startOfToday }, study: NON_FORM_STUDY_WHERE } }), 0),
    safeQuery(prisma.verification.count({ where: { status: "PENDING" } }), 0),
    safeQuery(
      prisma.moderationReport.count({
        where: { status: { in: ["OPEN", "INVESTIGATING"] } },
      }),
      0
    ),
    safeQuery(
      prisma.moderationReport.count({
        where: {
          status: { in: ["OPEN", "INVESTIGATING"] },
          deadline: { lt: now },
        },
      }),
      0
    ),
    safeQuery(prisma.studyPayment.count({ where: { status: "FAILED" } }), 0),
    safeQuery(
      prisma.activityLog.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true, role: true } } },
      }),
      []
    ),
    getPlatformActivityTimeline(),
    getGeographicDistribution(),
  ]);

  const aiConfigured = isAnyKeySet(
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_1",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "GOOGLE_AI_KEY",
    "GOOGLE_API_KEY",
    "GROQ_API_KEY_1",
    "GROQ_API_KEY_2",
    "GROQ_API_KEY_3"
  );
  const integrations = [
    {
      name: "Database",
      detail: databaseHealth.status === "online" ? `${databaseHealth.latencyMs} ms` : "Connection failed",
      configured: databaseHealth.status === "online",
      icon: Database,
    },
    {
      name: "AI assistance",
      detail: aiConfigured ? "Configured" : "Not configured",
      configured: aiConfigured,
      icon: Sparkles,
    },
    {
      name: "Email delivery",
      detail: process.env.SMTP_USER && process.env.SMTP_PASS ? "Configured" : "Not configured",
      configured: Boolean(process.env.SMTP_USER && process.env.SMTP_PASS),
      icon: Mail,
    },
  ];

  const metrics = [
    {
      label: "People",
      value: totalUsers,
      detail: `${participantCount} participants · ${researcherCount} researchers`,
      href: "/admin/users",
      icon: Users,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-900/20 dark:text-blue-400",
    },
    {
      label: "Studies",
      value: totalStudies,
      detail: `${activeStudies} currently active`,
      href: "/admin/studies",
      icon: BookOpen,
      accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400",
    },
    {
      label: "Responses",
      value: totalResponses,
      detail: `${responsesToday} submitted today`,
      href: "/admin/studies",
      icon: Activity,
      accent: "text-violet-600 bg-violet-50 dark:bg-violet-900/20 dark:text-violet-400",
    },
    {
      label: "Needs review",
      value: pendingVerifications,
      detail: `${pendingVerifications} verification requests pending review`,
      href: "/admin/verifications",
      icon: ShieldCheck,
      accent:
        pendingVerifications > 0
          ? "text-amber-600 bg-amber-50 dark:bg-amber-900/20 dark:text-amber-400"
          : "text-muted-foreground bg-muted",
    },
  ];

  function roleLabel(role: string) {
    return role.toLowerCase().replace(/^\w/, (character) => character.toUpperCase());
  }

  return (
    <div className="w-full space-y-5 px-4 py-5 md:px-6 md:py-6">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Overview</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Live platform activity, moderation queues, and system status.
          </p>
        </div>
        <div
          className={`flex items-center gap-2 self-start rounded-sm border px-2.5 py-1 text-xs font-medium sm:self-auto ${
            databaseHealth.status === "online"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          {databaseHealth.status === "online" ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5" />
          )}
          {databaseHealth.status === "online" ? `Connected (${databaseHealth.latencyMs ?? 0} ms)` : "Database offline"}
        </div>
      </header>

      <section aria-label="Platform key metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Link href={metric.href} key={metric.label} className="group block">
            <Card className="h-full transition-colors group-hover:border-primary/30">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-muted-foreground">{metric.label}</p>
                    <p className="mt-1 text-2xl font-bold text-foreground">{metric.value.toLocaleString()}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{metric.detail}</p>
                  </div>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${metric.accent}`}>
                    <metric.icon className="h-4 w-4" />
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <AdminCharts initialTimeline={activityTimeline} />

      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Queues &amp; reach</CardTitle>
            <CardDescription>Pending reviews, geographic spread, and services</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Link
              href="/admin/verifications"
              className="flex items-center gap-3 rounded-md border border-border p-3 transition-colors hover:bg-muted/50"
            >
              <ShieldCheck className="h-4 w-4 text-blue-600 shrink-0" />
              <span className="flex-1 text-xs font-medium text-foreground">Identity verifications</span>
              <span className="text-xs text-muted-foreground">{pendingVerifications} pending</span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            <Link
              href="/admin/moderation"
              className="flex items-center gap-3 rounded-md border border-border p-3 transition-colors hover:bg-muted/50"
            >
              <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="flex-1 text-xs font-medium text-foreground">Moderation reports</span>
              <span className="text-xs text-muted-foreground">
                {openModerationReports} open
                {overdueModerationReports > 0 && ` · ${overdueModerationReports} overdue`}
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            <Link
              href="/admin/geographic"
              className="flex items-center gap-3 rounded-md border border-border p-3 transition-colors hover:bg-muted/50"
            >
              <Compass className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="flex-1 text-xs font-medium text-foreground">Geographic reach</span>
              <span className="text-xs text-muted-foreground">
                {geographicSnapshot.totals.activeHubs} active hubs · {geographicSnapshot.totals.mappedUsers} mapped
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
            {failedPayments > 0 && (
              <Link
                href="/admin/logs"
                className="flex items-center gap-3 rounded-md border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3 transition-colors hover:bg-rose-100/50"
              >
                <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                <span className="flex-1 text-xs font-medium text-foreground">Failed payments</span>
                <span className="text-xs text-rose-600 font-semibold">{failedPayments}</span>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
              </Link>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground">
              {integrations.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border px-2 py-1"
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      item.configured ? "bg-emerald-600" : "bg-muted-foreground/40"
                    }`}
                  />
                  {item.name}: {item.detail}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-base">Recent activity</CardTitle>
              <CardDescription>Latest recorded platform events</CardDescription>
            </div>
            <Link
              href="/admin/logs"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Logs <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No recorded activity yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {recentLogs.map((log) => (
                  <div key={log.id} className="flex min-w-0 items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary/70" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-foreground">
                        {log.action.replace(/_/g, " ").toLowerCase().replace(/^\w/, (character) => character.toUpperCase())}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                        {log.user?.name ?? "System"}
                        {log.user?.role && ` · ${roleLabel(log.user.role)}`}
                        {" · "}
                        {log.createdAt.toLocaleString(undefined, {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
