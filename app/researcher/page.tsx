import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import {
  Card, CardContent, CardFooter, CardHeader, CardTitle,
} from "../components/ui/Card";
import { ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { DashboardGreeting } from "../components/layout/DashboardGreeting";
import { BookOpen, Users, TrendingUp, ArrowRight, FilePlus } from "lucide-react";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export default async function ResearcherDashboard() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.role !== "RESEARCHER") redirect("/dashboard");

  const studies = await prisma.study.findMany({
    where: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
    include: {
      _count: { select: { questions: true, responses: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  const totalResponses = studies.reduce((sum, s) => sum + s._count.responses, 0);
  const activeStudies = studies.filter((s) => s.status === "ACTIVE").length;
  const totalSpend = studies.reduce((sum, s) => sum + s.creditsPaid, 0);
  const recentStudies = studies.slice(0, 3);

  const statCards = [
    {
      label: "Your studies",
      value: studies.length,
      sub: "All research studies",
      icon: <BookOpen className="w-5 h-5" />,
      color: "text-cyan-900 bg-cyan-50 dark:bg-cyan-950/40 dark:text-cyan-300",
      href: "/researcher/studies",
    },
    {
      label: "Active studies",
      value: activeStudies,
      sub: "Collecting responses now",
      icon: <Users className="w-5 h-5" />,
      color: "text-primary bg-primary/5 dark:bg-primary/15",
      href: "/researcher/studies",
    },
    {
      label: "Responses",
      value: totalResponses,
      sub: "Across your studies",
      icon: <TrendingUp className="w-5 h-5" />,
      color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 dark:text-emerald-400",
      href: "/researcher/studies",
    },
  ];

  function statusVariant(status: string) {
    if (status === "ACTIVE") return "success";
    if (status === "COMPLETED") return "secondary";
    return "warning";
  }

  return (
    <div className="w-full px-4 py-5 md:px-6 md:py-6">
      {/* Page Header */}
      <div className="mb-5 flex items-center justify-between gap-4 flex-wrap">
        <DashboardGreeting
          userId={user.id}
          firstName={user.name.split(" ")[0]}
          hasPriorActivity={studies.length > 0}
          firstTimeSubtitle="Create your first study to collect data and analyze results."
          returningSubtitle="A quick overview of your research activity."
        />
        {studies.length > 0 && (
          <ButtonLink href="/researcher/studies/new" className="gap-2">
            <FilePlus className="w-4 h-4" />
            Create study
          </ButtonLink>
        )}
      </div>

      {/* Stat Cards */}
      {studies.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          {statCards.map((card) => (
            <Link key={card.label} href={card.href}>
              <Card className="h-full cursor-pointer transition-colors hover:border-primary/40">
                <CardContent className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">{card.label}</p>
                    <p className="mt-1 text-2xl font-bold leading-none text-foreground">{card.value}</p>
                    <p className="mt-1.5 text-xs text-muted-foreground">{card.sub}</p>
                  </div>
                  <div className={`shrink-0 rounded-md p-2 ${card.color}`}>{card.icon}</div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}

      {/* Studies Section */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-foreground">My Research Studies</h2>
          {studies.length > 0 && (
            <ButtonLink href="/researcher/studies" variant="ghost" size="sm" className="gap-1 text-xs">
              View all <ArrowRight className="w-3.5 h-3.5" />
            </ButtonLink>
          )}
        </div>

        {studies.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-md bg-cyan-50 dark:bg-cyan-950/40">
                <BookOpen className="w-7 h-7 text-primary" />
              </div>
              <h3 className="text-lg font-semibold text-foreground mb-1">Start with one study</h3>
              <p className="text-sm text-muted-foreground mb-6 max-w-sm">
                Set up a questionnaire, choose how to collect responses, and manage everything from your study workspace.
              </p>
              <ButtonLink href="/researcher/studies/new" className="gap-2">
                <FilePlus className="w-4 h-4" />
                Create your first study
              </ButtonLink>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 lg:grid-cols-3">
            {recentStudies.map((study) => (
              <Card key={study.id} className="flex min-w-0 flex-col transition-colors hover:border-primary/40">
                <CardHeader className="pb-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge variant={statusVariant(study.status) as "success" | "secondary" | "warning"}>
                      {study.status}
                    </Badge>
                    {study.category && (
                      <span className="truncate rounded bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                        {study.category}
                      </span>
                    )}
                  </div>
                  <CardTitle className="line-clamp-2 text-sm leading-snug">
                    {study.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex-1 space-y-3 pb-3">
                  <p className="line-clamp-2 text-xs text-muted-foreground">
                    {study.description || "No description added."}
                  </p>
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-muted-foreground">Responses</span>
                    <span className="font-semibold text-foreground">
                        {study._count.responses}
                        {study.participantTarget > 0 && (
                          <span className="font-normal text-muted-foreground">
                            {" "}/ {study.participantTarget}
                          </span>
                        )}
                    </span>
                  </div>
                  {study.participantTarget > 0 && (
                    <div
                      role="progressbar"
                      aria-label={`${study.title} response progress`}
                      aria-valuemin={0}
                      aria-valuemax={study.participantTarget}
                      aria-valuenow={Math.min(study._count.responses, study.participantTarget)}
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.min(100, (study._count.responses / study.participantTarget) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </CardContent>
                <CardFooter className="mt-auto border-t border-border pt-3 flex gap-2">
                  <ButtonLink href={`/researcher/studies/${study.id}`} variant="ghost" size="sm" className="flex-1 justify-between">
                    Open study <ArrowRight className="w-3.5 h-3.5" />
                  </ButtonLink>
                  {study._count.responses > 0 && (
                    <ButtonLink
                      href={`/researcher/studies/${study.id}?view=visualizations`}
                      variant="outline"
                      size="sm"
                      className="text-xs text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/10"
                    >
                      Analyze
                    </ButtonLink>
                  )}
                </CardFooter>
              </Card>
            ))}
            <details className="rounded-md border border-border bg-card p-4 lg:col-span-3">
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                Financial overview
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">
                Credits paid to participants:{" "}
                <span className="font-semibold text-foreground">{totalSpend.toLocaleString()} TC</span>
              </p>
            </details>
          </div>
        )}
      </div>
    </div>
  );
}
