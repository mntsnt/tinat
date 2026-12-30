import { redirect } from "next/navigation";
import { getSession } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import {
  Card, CardContent, CardFooter, CardHeader, CardTitle,
} from "../components/ui/Card";
import { ButtonLink } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import { DashboardGreeting } from "../components/layout/DashboardGreeting";
import { StudyDeleteButton } from "../components/StudyDeleteButton";
import { BookOpen, ArrowRight, FilePlus, Users, MessageSquare, TrendingUp } from "lucide-react";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { StudyDescription } from "@/app/components/ui/StudyDescription";
import { PageShell } from "@/app/components/ui/PageShell";
import { DailyStudyCard } from "./components/DailyStudyCard";

export default async function ResearcherDashboard() {
  const session = await getSession();
  if (!session) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user || user.role !== "RESEARCHER") redirect("/dashboard");

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [studies, pendingCollectorApps, recentStudyComments, recentResponses] =
    await Promise.all([
      prisma.study.findMany({
        where: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        include: {
          _count: { select: { questions: true, responses: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.collectorApplication.findMany({
        where: {
          status: "PENDING",
          study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        },
        select: { studyId: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.studyComment.findMany({
        where: {
          createdAt: { gte: sevenDaysAgo },
          study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        },
        select: { id: true, studyId: true, parentId: true, userId: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.response.findMany({
        where: {
          submittedAt: { gte: sevenDaysAgo },
          study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        },
        select: { submittedAt: true },
      }),
    ]);

  // Only surface comment threads where a participant's latest message has not been replied to by the researcher yet.
  const commentThreads = new Map<
    string,
    { studyId: string; latestParticipantAt: number | null; latestResearcherReplyAt: number | null }
  >();
  for (const comment of recentStudyComments) {
    const threadId = comment.parentId ?? comment.id;
    const timestamp = comment.createdAt.getTime();
    const existing = commentThreads.get(threadId) ?? {
      studyId: comment.studyId,
      latestParticipantAt: null,
      latestResearcherReplyAt: null,
    };
    if (comment.userId === user.id) {
      if (comment.parentId !== null) {
        if (existing.latestResearcherReplyAt === null || timestamp > existing.latestResearcherReplyAt) {
          existing.latestResearcherReplyAt = timestamp;
        }
      }
    } else if (existing.latestParticipantAt === null || timestamp > existing.latestParticipantAt) {
      existing.latestParticipantAt = timestamp;
    }
    commentThreads.set(threadId, existing);
  }
  const unansweredComments = Array.from(commentThreads.values())
    .filter(
      (thread): thread is { studyId: string; latestParticipantAt: number; latestResearcherReplyAt: number | null } =>
        thread.latestParticipantAt !== null &&
        (thread.latestResearcherReplyAt === null ||
          thread.latestResearcherReplyAt < thread.latestParticipantAt)
    )
    .sort((a, b) => b.latestParticipantAt - a.latestParticipantAt);

  const dateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dayLabelFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    weekday: "short",
  });
  const tooltipDateFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Addis_Ababa",
    month: "short",
    day: "numeric",
  });

  const bucketCounts = new Map<string, number>();
  for (const response of recentResponses) {
    const key = dateKeyFormatter.format(response.submittedAt);
    bucketCounts.set(key, (bucketCounts.get(key) ?? 0) + 1);
  }

  const last7Days = Array.from({ length: 7 }, (_, idx) => {
    const date = new Date(Date.now() - (6 - idx) * 24 * 60 * 60 * 1000);
    const key = dateKeyFormatter.format(date);
    return {
      key,
      label: dayLabelFormatter.format(date).slice(0, 1),
      tooltipDate: tooltipDateFormatter.format(date),
      count: bucketCounts.get(key) ?? 0,
    };
  });
  const maxDailyCount = Math.max(1, ...last7Days.map((day) => day.count));
  const sevenDayTotal = last7Days.reduce((sum, day) => sum + day.count, 0);
  const avgPerDay = sevenDayTotal / 7;
  const hasAttention =
    pendingCollectorApps.length > 0 || unansweredComments.length > 0;

  const totalResponses = studies.reduce((sum, s) => sum + s._count.responses, 0);
  const activeStudies = studies.filter((s) => s.status === "ACTIVE").length;
  const totalSpend = studies.reduce((sum, s) => sum + s.creditsPaid, 0);
  const recentStudies = studies.slice(0, 3);

  const stats = [
    { label: "Studies", value: studies.length },
    { label: "Active studies", value: activeStudies },
    { label: "Responses", value: totalResponses },
  ];

  function statusVariant(status: string) {
    if (status === "ACTIVE") return "success";
    if (status === "COMPLETED") return "secondary";
    return "warning";
  }

  return (
    <PageShell>
      {/* Page Header */}
      <div className="mb-5 flex items-center justify-between gap-4 flex-wrap">
        <DashboardGreeting
          userId={user.id}
          firstName={user.name.split(" ")[0]}
          hasPriorActivity={studies.length > 0}
          firstTimeSubtitle="Your research workspace is ready."
          returningSubtitle="Your research at a glance."
        />
        {studies.length > 0 && (
          <ButtonLink href="/researcher/studies/new" className="gap-2">
            <FilePlus className="w-4 h-4" />
            Create study
          </ButtonLink>
        )}
      </div>

      {/* Needs your attention */}
      {hasAttention && (
        <section
          aria-label="Needs your attention"
          className="mb-5 flex flex-wrap items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2.5"
        >
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Needs attention
          </span>
          {pendingCollectorApps.length > 0 && (
            <ButtonLink
              href={`/researcher/studies/${pendingCollectorApps[0].studyId}?view=collectors`}
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 border-amber-500/30 bg-amber-500/10 px-2.5 text-xs text-amber-800 hover:bg-amber-500/15 dark:text-amber-300"
            >
              <Users className="h-3.5 w-3.5" />
              {pendingCollectorApps.length}{" "}
              {pendingCollectorApps.length === 1
                ? "collector application"
                : "collector applications"}
            </ButtonLink>
          )}
          {unansweredComments.length > 0 && (
            <ButtonLink
              href={`/researcher/studies/${unansweredComments[0].studyId}?view=discussion`}
              variant="outline"
              size="sm"
              className="h-7 gap-1.5 px-2.5 text-xs"
            >
              <MessageSquare className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {unansweredComments.length}{" "}
              {unansweredComments.length === 1
                ? "unanswered comment (7d)"
                : "unanswered comments (7d)"}
            </ButtonLink>
          )}
        </section>
      )}

      {/* Study summary */}
      {studies.length > 0 && (
        <div className="mb-6 grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
          <dl className="grid grid-cols-3 divide-x divide-border rounded-md border border-border bg-card">
            {stats.map((stat) => (
              <div key={stat.label} className="px-3 py-3 text-center sm:px-4">
                <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                <dd className="mt-1 text-lg font-semibold text-foreground">{stat.value}</dd>
              </div>
            ))}
          </dl>

          <div
            aria-label="7-day response velocity"
            className="flex items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>7-day pace</span>
              </div>
              <p className="mt-1 text-lg font-semibold text-foreground leading-none">
                {sevenDayTotal}
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  {avgPerDay.toFixed(1)}/day
                </span>
              </p>
            </div>
            <div className="flex items-end gap-1.5 h-12 shrink-0" role="img" aria-label={`${sevenDayTotal} responses in the last 7 days`}>
              {last7Days.map((day) => {
                const heightPct = day.count === 0 ? 10 : Math.max(22, Math.round((day.count / maxDailyCount) * 100));
                return (
                  <div
                    key={day.key}
                    title={`${day.tooltipDate}: ${day.count} ${day.count === 1 ? "response" : "responses"}`}
                    className="flex h-full flex-col items-center justify-end gap-1"
                  >
                    <div className="flex h-8 w-3 items-end">
                      <span
                        className={`w-full rounded-xs transition-all ${
                          day.count > 0
                            ? "bg-emerald-600 dark:bg-emerald-500"
                            : "bg-muted"
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] leading-none text-muted-foreground">
                      {day.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Studies Section */}
      <div>
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-foreground">Your studies</h2>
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
                Create a questionnaire and choose how to collect responses.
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
                  <StudyDescription
                    content={study.description || "No description added."}
                    className="line-clamp-2 text-xs text-muted-foreground"
                  />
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
                <CardFooter className="mt-auto border-t border-border pt-3 flex items-center gap-2">
                  <ButtonLink
                    href={study.status === "DRAFT" ? `/researcher/studies/new?draftId=${study.id}` : `/researcher/studies/${study.id}`}
                    variant="ghost"
                    size="sm"
                    className="flex-1 justify-between"
                  >
                    {study.status === "DRAFT" ? "Continue editing" : "Open study"} <ArrowRight className="w-3.5 h-3.5" />
                  </ButtonLink>
                  {study.status === "DRAFT" && (
                    <StudyDeleteButton
                      studyId={study.id}
                      studyTitle={study.title}
                      status={study.status}
                    />
                  )}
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

      {/* Daily study discovery */}
      <DailyStudyCard />
    </PageShell>
  );
}
