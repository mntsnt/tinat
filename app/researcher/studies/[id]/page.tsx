/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "../../../../lib/auth";
import { prisma } from "../../../../lib/prisma";
import FundStudyButton from "../../../components/FundStudyButton";
import PublishUnfundedButton from "../../../components/PublishUnfundedButton";
import { StudyDeleteButton } from "../../../components/StudyDeleteButton";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { ButtonLink, getButtonClasses } from "../../../components/ui/Button";
import { AIAnalysisTab } from "./AIAnalysisTab";
import { StudyCollectorsTab } from "./StudyCollectorsTab";
import { DataVisualizationStudio } from "./DataVisualizationStudio";
import { StudyShareLink } from "./StudyShareLink";
import { StudySettingsTab } from "./StudySettingsTab";
import { StudyCalculatorsTab } from "./StudyCalculatorsTab";
import { PrintableQuestionnaireButton } from "./PrintableQuestionnaireButton";
import { StudyCustomExportModal } from "../../../components/studies/StudyCustomExportModal";
import { Star, Paperclip, BarChart3 } from "lucide-react";
import { ThemeToggle } from "../../../components/ThemeToggle";
import { DashboardNotificationBell } from "../../../components/layout/DashboardNotificationBell";
import { StudyDetailSidebar } from "./StudyDetailSidebar";
import { AnalysisStudioGuide } from "./AnalysisStudioGuide";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { StudyDescription } from "@/app/components/ui/StudyDescription";
import { normalizeBannerAspect } from "@/lib/studyBanners";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

const studyViews = [
  { id: "overview", label: "Overview" },
  { id: "analysis", label: "AI analysis" },
  { id: "visualizations", label: "Data visualizations" },
  { id: "analysis-guide", label: "Analysis Studio Guide" },
  { id: "calculators", label: "Research Calculators" },
  { id: "responses", label: "Responses" },
  { id: "collectors", label: "Data Collectors" },
  { id: "discussion", label: "Discussion & feedback" },
  { id: "settings", label: "Settings" },
] as const;

export default async function ResearchStudyPage({ params, searchParams }: Props) {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  const [{ id }, query] = await Promise.all([params, searchParams]);
  const requestedView = Array.isArray(query.view) ? query.view[0] : query.view;
  const activeView = studyViews.find((view) => view.id === requestedView)?.id ?? "overview";

  const study = await prisma.study.findUnique({
    where: { id },
    include: {
      questions: { include: { options: true, rows: true }, orderBy: { order: "asc" } },
      responses: { include: { answers: true, collector: { select: { id: true, name: true } } }, orderBy: { submittedAt: "desc" } },
      likes: true,
      comments: {
        where: { parentId: null },
        include: {
          user: { select: { id: true, name: true, avatarUrl: true, role: true } },
          replies: {
            include: { user: { select: { id: true, name: true, avatarUrl: true, role: true } } },
            orderBy: { createdAt: "asc" }
          }
        },
        orderBy: { createdAt: "desc" }
      },
      ratings: {
        include: { user: { select: { id: true, name: true, avatarUrl: true } } },
        orderBy: { createdAt: "desc" }
      },
      dataCollectors: { select: { id: true } },
      ethicsApproval: { select: { status: true } },
    },
  });

  if (!study) {
    notFound();
  }

  if (isTinatFormRecord(study)) {
    redirect(`/forms/${study.id}/responses`);
  }

  const activeStudy = study!;

  if (activeStudy.researcherId !== session.userId) {
    redirect("/researcher");
  }

  const researcher = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { name: true, email: true, avatarUrl: true, faydaVerified: true },
  });

  const totalResponses = activeStudy.responses.length;
  const totalComments = activeStudy.comments.reduce((total, comment) => total + 1 + comment.replies.length, 0);
  const fieldCollectedResponses = activeStudy.responses.filter(r => r.collectionMethod === "FIELD_COLLECTED").length;
  const selfResponses = totalResponses - fieldCollectedResponses;

  // Group by collector
  const collectorStats = activeStudy.responses
    .filter(r => r.collectionMethod === "FIELD_COLLECTED" && r.collector)
    .reduce((acc, r) => {
      const name = r.collector!.name || "Unknown";
      acc[name] = (acc[name] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

  const participantTargetReached = study.participantTarget > 0 && totalResponses >= study.participantTarget;
  const fundingComplete = study.budgetCredits > 0 && study.creditsPaid >= study.budgetCredits;

  function getAnswer(response: (typeof activeStudy.responses)[number], questionId: string) {
    return response.answers.find((answer) => answer.questionId === questionId);
  }

  function percentage(count: number) {
    if (totalResponses === 0) return 0;
    return Math.round((count / totalResponses) * 100);
  }

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden bg-background">
      {/* ── Left Study Navigation Sidebar (Overview, AI analysis, Visualizations, Responses, Collectors, Discussion) ── */}
      <StudyDetailSidebar
        studyId={study.id}
        studyTitle={study.title}
        studyStatus={study.status}
        category={study.category}
        activeView={activeView}
        totalResponses={totalResponses}
        totalCollectors={study.dataCollectors?.length ?? 0}
        totalComments={totalComments}
        userName={researcher?.name || "Researcher"}
        userEmail={researcher?.email || undefined}
        avatarUrl={researcher?.avatarUrl || undefined}
      />

      {/* ── Right Content Area: Minimal Top Bar + Scrollable Study View ── */}
      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
        {/* Top Header Bar */}
        <header className="hidden md:flex sticky top-0 z-40 shrink-0 h-14 border-b border-border bg-card/95 backdrop-blur-md px-4 sm:px-6 items-center justify-end gap-4">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeToggle />
            <DashboardNotificationBell />
          </div>
        </header>

        {activeView === "analysis" ? (
          /* ── View 2: Fixed-Viewport AI Analysis Workspace ── */
          <main className="flex-1 min-h-0 overflow-hidden bg-muted/10 p-3 sm:p-4 lg:p-5 flex flex-col">
            <div className="w-full max-w-[1600px] mx-auto flex-1 min-h-0 flex flex-col">
              <AIAnalysisTab
                studyId={study.id}
                studyTitle={study.title}
                responsesCount={totalResponses}
                participantTarget={study.participantTarget}
                category={study.category}
                studyType={study.studyType}
                status={study.status}
                objective={study.objective}
                description={study.description}
                targetPopulation={study.targetPopulation}
                estimatedMinutes={study.estimatedMinutes}
                rewardCredits={study.rewardCredits}
                questionCount={study.questions.length}
                fieldCollectedResponses={fieldCollectedResponses}
                selfResponses={selfResponses}
              />
            </div>
          </main>
        ) : activeView === "analysis-guide" ? (
          /* ── Fixed-Viewport Analysis Studio Guide ── */
          <main className="flex-1 min-h-0 overflow-hidden bg-muted/10">
            <AnalysisStudioGuide studyId={study.id} />
          </main>
        ) : (
          /* ── Scrollable Main Content for Standard Views ── */
          <main className="flex-1 min-h-0 overflow-y-auto [scrollbar-gutter:stable] bg-muted/10 px-4 sm:px-6 lg:px-8 xl:px-10 py-6 pb-20">
            <div className="w-full max-w-6xl mx-auto space-y-5 transition-all duration-200">
        {/* Study Info Header on Overview */}
        {activeView === "overview" && (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              {study.category && (
                <>
                  <span className="text-foreground/80">{study.category}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{study.isPrivate ? "Private" : "Public"}</span>
              {study.collectorsNeeded > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {study.collectorsNeeded} field collectors ·{" "}
                    {study.collectorPayRateCents > 0 ? "Paid" : "Volunteer"}
                  </span>
                </>
              )}
              {study.estimatedMinutes && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{study.estimatedMinutes} min</span>
                </>
              )}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">{study.title}</h1>
          </div>
        )}

        {/* ── View 1: Overview ── */}
        {activeView === "overview" && (
          <div className="space-y-5">
          {(study.objective || study.targetPopulation || study.description) && (
            <section aria-label="Study overview" className="max-w-3xl space-y-3 border-b border-border pb-5">
              {study.objective && (
                <div>
                  <h2 className="text-xs font-medium text-muted-foreground">Objective</h2>
                  <p className="mt-1 text-sm leading-6 text-foreground">{study.objective}</p>
                </div>
              )}
              {study.targetPopulation && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Target population</span>
                  <span aria-hidden="true"> · </span>
                  {study.targetPopulation}
                </p>
              )}
              {study.description && (
                <StudyDescription
                  content={study.description}
                  className="text-sm text-muted-foreground"
                />
              )}
            </section>
          )}

          <StudyShareLink studyId={study.id} studyTitle={study.title} />

          {study.status === "DRAFT" && study.budgetCredits > study.creditsPaid && (
            <FundStudyButton
              studyId={study.id}
              amount={study.budgetCredits - study.creditsPaid}
            />
          )}

          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(16rem,1fr)]">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Study status</h2>
            {study.status === "DRAFT" && (
              <div className="flex flex-col gap-3 rounded-md bg-muted/40 p-3 sm:flex-row sm:items-center sm:justify-between">
                {!researcher?.faydaVerified ? (
                  <>
                    <div className="text-sm">
                      <p className="font-medium text-foreground">Verify Fayda to publish</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Required to activate researcher studies.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <ButtonLink href="/researcher/settings#verification" variant="outline" size="sm">
                        Verify Fayda
                      </ButtonLink>
                      <StudyDeleteButton
                        studyId={study.id}
                        studyTitle={study.title}
                        redirectAfterDelete="/researcher/studies"
                        variant="button"
                        label="Delete Draft"
                        status="DRAFT"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-sm">
                      <p className="font-medium text-foreground">Draft</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Open the study to participants. They receive {study.rewardCredits} TC per verified response.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <PublishUnfundedButton
                        studyId={study.id}
                        label="Publish study"
                        ethicsStatus={activeStudy.ethicsApproval?.status ?? null}
                        ethicsExempt={activeStudy.ethicsExempt}
                      />
                      <StudyDeleteButton
                        studyId={study.id}
                        studyTitle={study.title}
                        redirectAfterDelete="/researcher/studies"
                        variant="button"
                        label="Delete Draft"
                        status="DRAFT"
                      />
                    </div>
                  </>
                )}
              </div>
            )}
            {study.status === "ACTIVE" && <p className="text-sm text-muted-foreground">Accepting participant responses.</p>}
            {study.status === "PAUSED" && <p className="text-sm text-muted-foreground">Not accepting responses while paused.</p>}
            {study.status === "COMPLETED" && <p className="text-sm text-muted-foreground">Data collection is complete.</p>}

            <div className="space-y-1">
            {participantTargetReached && (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Participant target reached.</p>
            )}
            {fundingComplete && (
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Study budget fully funded.</p>
            )}
            </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Export data</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Download the full de-identified dataset, or clean the analysis cohort before exporting an SPSS file.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`/api/auth/studies/${study.id}/export`} className={getButtonClasses("outline", "sm")}>
              Export CSV
            </a>
            <a href={`/api/auth/studies/${study.id}/export/excel`} className={getButtonClasses("outline", "sm")}>
              Export Excel
            </a>
            <a href={`/api/studies/${study.id}/export/stata`} className={getButtonClasses("outline", "sm")}>
              Export Stata
            </a>
            <a href={`/api/studies/${study.id}/export/r`} className={getButtonClasses("outline", "sm")}>
              Export R / RStudio
            </a>
            <Link
              href={`/researcher/studies/${study.id}?view=visualizations`}
              className={getButtonClasses("outline", "sm")}
            >
              Clean &amp; Export SPSS
            </Link>
            <Link
              href={`/research-tools/graph-builder?studyId=${study.id}`}
              className={getButtonClasses("outline", "sm")}
            >
              Open in Graph Builder
            </Link>
            <StudyCustomExportModal
              studyId={study.id}
              studyTitle={study.title}
              questions={study.questions.map((q) => ({
                id: q.id,
                text: q.text,
                type: q.type,
              }))}
              responses={study.responses.map((r) => ({
                id: r.id,
                respondentCode: r.respondentCode,
                submittedAt: r.submittedAt.toISOString(),
                answers: r.answers.map((a) => ({
                  questionId: a.questionId,
                  textValue: a.textValue,
                  numberValue: a.numberValue,
                })),
              }))}
            />
            <PrintableQuestionnaireButton
              studyTitle={study.title}
              studyCategory={study.category}
              studyObjective={study.objective}
              questions={study.questions}
            />
          </div>
        </section>
      </div>

          <section className="space-y-4 border-t border-border pt-4">
            <h2 className="sr-only">Study details</h2>
            <dl className="grid max-w-md grid-cols-2 gap-4">
              <div>
                <dt className="text-xs text-muted-foreground">Participants</dt>
                <dd className="mt-1 text-xl font-semibold text-foreground">
                  {totalResponses}
                  {study.participantTarget > 0 && <span className="text-sm font-normal text-muted-foreground"> / {study.participantTarget}</span>}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Questions</dt>
                <dd className="mt-1 text-xl font-semibold text-foreground">{study.questions.length}</dd>
              </div>
            </dl>

            {fieldCollectedResponses > 0 && (
              <details className="border-t border-border pt-3">
                <summary className="cursor-pointer text-xs font-medium text-foreground">
                  Collection breakdown
                </summary>
                <div className="mt-3">
                  <dl className="grid grid-cols-2 gap-4">
                    <div>
                      <dt className="text-xs text-muted-foreground mb-1">Self Responses</dt>
                      <dd className="text-lg font-bold">{selfResponses}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground mb-1">Field Collected</dt>
                      <dd className="text-lg font-bold">{fieldCollectedResponses}</dd>
                    </div>
                  </dl>

                  {Object.keys(collectorStats).length > 0 && (
                    <dl className="mt-4 space-y-2">
                      <dt className="text-xs text-muted-foreground">By data collector</dt>
                      {Object.entries(collectorStats).map(([name, count]) => (
                        <div key={name} className="flex justify-between text-sm items-center py-1">
                          <dt className="font-medium text-foreground">{name}</dt>
                          <dd className="text-muted-foreground">{count} responses</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>
              </details>
            )}

            <details className="border-t border-border pt-3">
              <summary className="cursor-pointer text-xs font-medium text-foreground">
                Participation &amp; rewards
              </summary>
              <div className="mt-3 max-w-3xl">
                <dl className="divide-y divide-border">
                  <div className="flex justify-between gap-4 py-2 text-sm">
                    <dt className="text-muted-foreground">Participant reward</dt>
                    <dd className="font-medium text-foreground">+{study.rewardCredits} TC / response</dd>
                  </div>
                  <div className="flex justify-between gap-4 py-2 text-sm">
                    <dt className="text-muted-foreground">Platform credits issued</dt>
                    <dd className="font-medium text-foreground">{totalResponses * study.rewardCredits} TC</dd>
                  </div>
                </dl>

            {study.participantTarget > 0 && (
              <div className="mt-4">
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-muted-foreground">Target Progress</span>
                  <span className="font-medium text-foreground">{Math.min(100, Math.round((totalResponses / study.participantTarget) * 100))}%</span>
                </div>
                <div className="w-full bg-muted rounded-full h-2.5">
                  <div 
                    className="bg-emerald-600 h-2.5 rounded-full transition-all duration-300" 
                    style={{ width: `${Math.min(100, Math.round((totalResponses / study.participantTarget) * 100))}%` }}
                  ></div>
                </div>
              </div>
            )}
              </div>
            </details>
          </section>
        </div>
      )}

      {/* ── View 3: Study Data Analysis Studio ── */}
      {activeView === "visualizations" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          {totalResponses > 0 ? (
            <div className="mb-6">
              <DataVisualizationStudio
                studyId={study.id}
                studyTitle={study.title}
                questions={study.questions}
                responses={study.responses}
                participantTarget={study.participantTarget}
              />
            </div>
          ) : (
            <Card className="border-dashed">
              <CardContent className="py-12 text-center">
                <h2 className="text-lg font-semibold text-foreground">Data Analysis Studio unlocks with responses</h2>
                <p className="mt-1 text-sm text-muted-foreground">Charts, Table 1, cleaning tools, group tests, and regression modeling appear once participants submit responses.</p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ── View: Integrated Study Calculators ── */}
      {activeView === "calculators" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <StudyCalculatorsTab
            study={{
              id: activeStudy.id,
              title: activeStudy.title,
              participantTarget: activeStudy.participantTarget,
              targetPopulation: activeStudy.targetPopulation,
            }}
            questions={activeStudy.questions}
            responses={activeStudy.responses}
          />
        </div>
      )}

      {/* ── View 4: Responses ── */}
      {activeView === "responses" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-2 border-b border-border">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">Question-by-Question Breakdown</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Raw response tallies, linear scale averages, and frequency distributions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={`/researcher/studies/${study.id}?view=visualizations`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card hover:bg-muted text-xs font-semibold text-emerald-600 dark:text-emerald-400 transition-colors shadow-2xs"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Visual Figures &amp; Charts</span>
              </Link>
              <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-muted text-muted-foreground">
                {totalResponses} responses
              </span>
            </div>
          </div>

      {totalResponses === 0 ? (
        <Card className="bg-muted/50 border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <h3 className="mb-2 text-lg font-semibold text-foreground">No responses yet</h3>
            <p className="text-muted-foreground">Analysis will appear when participants submit responses.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {study.questions.map((question, idx) => {
            const answers = study.responses
              .map((response) => getAnswer(response, question.id))
              .filter((answer): answer is NonNullable<typeof answer> => Boolean(answer));

            return (
              <Card key={question.id} className="transition-colors hover:border-emerald-500/40">
                <CardHeader className="pb-3 border-b border-border">
                  <div className="flex justify-between items-start gap-3">
                    <Link
                      href={`/researcher/studies/${study.id}/questions/${question.id}`}
                      className="group min-w-0 flex-1"
                    >
                      <CardTitle className="text-lg group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                        <span className="text-muted-foreground mr-2">{idx + 1}.</span>
                        {question.text}
                      </CardTitle>
                    </Link>
                    <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                      <Link
                        href={`/researcher/studies/${study.id}/questions/${question.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 px-2.5 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20 transition-colors"
                        title="Open deep analysis, interactive D3 graphs, and full data for this question"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>Analyze Question &rarr;</span>
                      </Link>
                      <Badge variant="secondary">{answers.length} Responses</Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="pt-4">
                  {/* NUMBER & LINEAR SCALE */}
                  {(question.type === "NUMBER" || question.type === "LINEAR_SCALE") && (() => {
                    const numbers = answers
                      .map((answer) => answer.numberValue)
                      .filter((value): value is number => value !== null && value !== undefined);

                    if (numbers.length === 0) return <p className="text-muted-foreground text-sm">No numerical data available.</p>;

                    const sum = numbers.reduce((a, b) => a + b, 0);
                    const average = sum / numbers.length;

                    return (
                      <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-4">
                          <div className="bg-muted/50 p-3 rounded-md border border-border text-center">
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Average</div>
                            <div className="text-xl font-bold text-foreground">{average.toFixed(2)}</div>
                          </div>
                          <div className="bg-muted/50 p-3 rounded-md border border-border text-center">
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Minimum</div>
                            <div className="text-xl font-bold text-foreground">{Math.min(...numbers)}</div>
                          </div>
                          <div className="bg-muted/50 p-3 rounded-md border border-border text-center">
                            <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Maximum</div>
                            <div className="text-xl font-bold text-foreground">{Math.max(...numbers)}</div>
                          </div>
                        </div>
                        {question.type === "LINEAR_SCALE" && (
                          <div className="mt-4 pt-4 border-t border-border">
                            <h4 className="text-sm font-medium mb-3">Distribution</h4>
                            <div className="space-y-2">
                              {Array.from({ length: (question.scaleMax || 5) - (question.scaleMin || 1) + 1 }).map((_, i) => {
                                const val = (question.scaleMin || 1) + i;
                                const count = numbers.filter(n => n === val).length;
                                return (
                                  <div key={val} className="relative pt-1">
                                    <div className="flex mb-1 items-center justify-between">
                                      <span className="text-sm font-medium text-foreground">{val}</span>
                                      <span className="text-sm font-medium text-muted-foreground">{count} ({percentage(count)}%)</span>
                                    </div>
                                    <div className="overflow-hidden h-2 text-xs flex rounded bg-muted">
                                      <div style={{ width: `${percentage(count)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-foreground justify-center bg-slate-600"></div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* YES / NO */}
                  {question.type === "YES_NO" && (() => {
                    const yes = answers.filter((answer) => answer.textValue === "Yes").length;
                    const no = answers.filter((answer) => answer.textValue === "No").length;

                    return (
                      <div className="space-y-3">
                        <div className="relative pt-1">
                          <div className="flex mb-2 items-center justify-between">
                            <div><span className="text-sm font-semibold inline-block py-1 px-2 uppercase rounded-sm text-success bg-emerald-200">Yes</span></div>
                            <div className="text-right"><span className="text-sm font-semibold inline-block text-success">{yes} ({percentage(yes)}%)</span></div>
                          </div>
                          <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-success/20">
                                                          <div style={{ width: `${percentage(yes)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-foreground justify-center bg-emerald-500"></div>
                          </div>
                        </div>
                        <div className="relative pt-1">
                          <div className="flex mb-2 items-center justify-between">
                            <div><span className="text-sm font-semibold inline-block py-1 px-2 uppercase rounded-sm text-rose-600 bg-rose-200">No</span></div>
                            <div className="text-right"><span className="text-sm font-semibold inline-block text-rose-600">{no} ({percentage(no)}%)</span></div>
                          </div>
                          <div className="overflow-hidden h-2 mb-4 text-xs flex rounded bg-rose-100">
                                                          <div style={{ width: `${percentage(no)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-foreground justify-center bg-rose-500"></div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* SINGLE CHOICE & DROPDOWN */}
                  {(question.type === "SINGLE_CHOICE" || question.type === "DROPDOWN") && (
                    <div className="space-y-4">
                      {question.options.map((option) => {
                        const count = answers.filter((answer) => answer.textValue === option.value).length;
                        return (
                          <div key={option.id} className="relative pt-1">
                            <div className="flex mb-1 items-center justify-between">
                              <span className="text-sm font-medium text-foreground">{option.text}</span>
                              <span className="text-sm font-medium text-muted-foreground">{count} ({percentage(count)}%)</span>
                            </div>
                            <div className="overflow-hidden h-2 text-xs flex rounded bg-muted">
                                                            <div style={{ width: `${percentage(count)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-foreground justify-center bg-slate-600"></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* MULTIPLE CHOICE */}
                  {question.type === "MULTIPLE_CHOICE" && (
                    <div className="space-y-4">
                      {question.options.map((option) => {
                        let count = 0;
                        answers.forEach((answer) => {
                          if (!answer.textValue) return;
                          try {
                            const selected = JSON.parse(answer.textValue);
                            if (Array.isArray(selected) && selected.includes(option.value)) {
                              count++;
                            }
                          } catch {}
                        });

                        return (
                          <div key={option.id} className="relative pt-1">
                            <div className="flex mb-1 items-center justify-between">
                              <span className="text-sm font-medium text-foreground">{option.text}</span>
                              <span className="text-sm font-medium text-muted-foreground">{count} ({percentage(count)}%)</span>
                            </div>
                            <div className="overflow-hidden h-2 text-xs flex rounded bg-muted">
                              <div style={{ width: `${percentage(count)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-slate-600"></div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* GRID TYPES */}
                  {(question.type === "MULTIPLE_CHOICE_GRID" || question.type === "CHECKBOX_GRID") && (
                    <div className="space-y-6">
                      {question.rows.map((row) => (
                        <div key={row.id} className="bg-muted/30 p-4 rounded-lg border border-border">
                          <h4 className="text-sm font-semibold mb-3">{row.text}</h4>
                          <div className="space-y-3">
                            {question.options.map((option) => {
                              let count = 0;
                              answers.forEach((answer) => {
                                if (!answer.textValue) return;
                                try {
                                  const parsed = JSON.parse(answer.textValue);
                                  if (question.type === "MULTIPLE_CHOICE_GRID") {
                                    if (parsed[row.value] === option.value) count++;
                                  } else {
                                    if (Array.isArray(parsed[row.value]) && parsed[row.value].includes(option.value)) count++;
                                  }
                                } catch {}
                              });
                              return (
                                <div key={option.id} className="relative pt-1">
                                  <div className="flex mb-1 items-center justify-between">
                                    <span className="text-sm font-medium text-foreground">{option.text}</span>
                                    <span className="text-sm font-medium text-muted-foreground">{count} ({percentage(count)}%)</span>
                                  </div>
                                  <div className="overflow-hidden h-2 text-xs flex rounded bg-muted">
                                    <div style={{ width: `${percentage(count)}%` }} className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-slate-600"></div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* TEXT / DATE / TIME / FILE_UPLOAD */}
                  {(question.type === "SHORT_TEXT" || question.type === "LONG_TEXT" || question.type === "DATE" || question.type === "TIME" || question.type === "FILE_UPLOAD") && (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-2">
                      {answers.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No responses.</p>
                      ) : (
                        answers.map((answer) => (
                          <div key={answer.id} className="bg-muted/50 p-3 rounded-md border border-border text-sm text-foreground">
                            {question.type === "FILE_UPLOAD" ? (
                              <a href={answer.textValue || "#"} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline flex items-center gap-1.5"><Paperclip className="w-3.5 h-3.5" /> View File</a>
                            ) : (
                              answer.textValue
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
        </div>
      )}

      {/* ── View 5: Discussion & Feedback ── */}
      {activeView === "collectors" && (
        <StudyCollectorsTab studyId={study.id} studyTitle={study.title} />
      )}

      {activeView === "discussion" && (
        <div className="space-y-6 animate-in fade-in duration-150">
          <section id="study-discussion" className="scroll-mt-6 space-y-6">
      {study.ratings && study.ratings.length > 0 && (
        <div className="mt-12">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground">Participant Reviews ({study.ratings.length})</h2>
              <p className="text-sm text-muted-foreground mt-1">Verified feedback from participants who completed this study.</p>
            </div>
            <div className="flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 px-3.5 py-1.5 rounded-sm">
              <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              <span className="text-sm font-bold text-amber-600 dark:text-amber-400">
                {(study.ratings.reduce((acc, r) => acc + r.rating, 0) / study.ratings.length).toFixed(1)} / 5.0
              </span>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {study.ratings.map((rating) => (
              <Card key={rating.id} className="border border-border">
                <CardContent className="pt-5">
                  <div className="flex items-start justify-between gap-4 mb-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center font-semibold text-xs text-primary">
                        {rating.user.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-foreground">{rating.user.name}</p>
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(rating.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${s <= rating.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"}`}
                        />
                      ))}
                    </div>
                  </div>
                  {rating.feedback ? (
                    <p className="text-xs text-foreground/80 mt-2 italic bg-muted/30 p-2.5 rounded-lg border border-border/50">
                      "{rating.feedback}"
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground italic mt-1">No written feedback provided.</p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Researcher Comments & Threaded Discussion View */}
      <div className="mt-12 mb-6 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Discussion ({totalComments})</h2>
          <p className="text-sm text-muted-foreground mt-1">Community inquiry and researcher responses regarding this protocol.</p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6 space-y-6">
          {study.comments.length === 0 ? (
            <p className="text-muted-foreground text-center py-6">No comments from participants yet.</p>
          ) : (
            study.comments.map((comment) => (
              <div key={comment.id} className="space-y-3">
                <div className="flex gap-4">
                  <Link
                    href={`/profile/${comment.user.id}`}
                    title={`View ${comment.user.name}'s profile`}
                    className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 hover:opacity-85 transition-opacity overflow-hidden"
                  >
                    {comment.user.avatarUrl ? (
                      <img src={comment.user.avatarUrl} alt={comment.user.name} className="w-full h-full rounded-full object-cover" />
                    ) : (
                      <span className="font-semibold text-primary">{comment.user.name.charAt(0).toUpperCase()}</span>
                    )}
                  </Link>
                  <div className="flex-1 bg-muted/30 rounded-md rounded-tl-none p-4 border border-border">
                    <div className="flex items-baseline justify-between gap-4 mb-2">
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/profile/${comment.user.id}`}
                          title={`View ${comment.user.name}'s profile`}
                          className="font-semibold text-sm hover:text-emerald-600 hover:underline transition-colors"
                        >
                          {comment.user.name}
                        </Link>
                        {comment.user.role === "RESEARCHER" ? (
                          <span className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-sm border border-emerald-500/20">
                            Researcher
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.5 rounded-sm border border-teal-500/20">
                            Participant
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">{new Date(comment.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <p className="text-sm text-foreground/90 whitespace-pre-wrap">{comment.text}</p>
                  </div>
                </div>

                {/* Nested Threaded Replies */}
                {comment.replies && comment.replies.length > 0 && (
                  <div className="pl-10 sm:pl-14 space-y-3">
                    {comment.replies.map(reply => (
                      <div key={reply.id} className="flex gap-3">
                        <Link
                          href={`/profile/${reply.user.id}`}
                          title={`View ${reply.user.name}'s profile`}
                          className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 text-xs font-semibold text-primary hover:opacity-85 transition-opacity overflow-hidden"
                        >
                          {reply.user.avatarUrl ? (
                            <img src={reply.user.avatarUrl} alt={reply.user.name} className="w-full h-full rounded-full object-cover" />
                          ) : (
                            reply.user.name.charAt(0).toUpperCase()
                          )}
                        </Link>
                        <div className="flex-1 bg-card rounded-md rounded-tl-none p-3.5 border border-border shadow-xs">
                          <div className="flex items-baseline justify-between gap-3 mb-1.5">
                            <div className="flex items-center gap-1.5">
                              <Link
                                href={`/profile/${reply.user.id}`}
                                title={`View ${reply.user.name}'s profile`}
                                className="font-semibold text-xs text-foreground hover:text-emerald-600 hover:underline transition-colors"
                              >
                                {reply.user.name}
                              </Link>
                              {reply.user.role === "RESEARCHER" ? (
                                <span className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-2 py-0.2 rounded-sm border border-emerald-500/20">
                                  Researcher
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold bg-teal-500/10 text-teal-600 dark:text-teal-400 px-2 py-0.2 rounded-sm border border-teal-500/20">
                                  Participant
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-muted-foreground">
                              {new Date(reply.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="text-xs text-foreground/90 whitespace-pre-wrap leading-relaxed">{reply.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
          </section>
        </div>
      )}

      {/* ── View 7: Settings & Controls ── */}
      {activeView === "settings" && (
        <div className="animate-in fade-in duration-150">
          <StudySettingsTab
            study={{
              id: study.id,
              title: study.title,
              category: study.category,
              objective: study.objective,
              description: study.description,
              status: study.status,
              targetPopulation: study.targetPopulation,
              estimatedMinutes: study.estimatedMinutes,
              participantTarget: study.participantTarget,
              rewardCredits: study.rewardCredits,
              studyType: study.studyType,
              responsesCount: totalResponses,
              isPrivate: Boolean(study.isPrivate),
              coverImageUrl: study.coverImageUrl,
              coverImageAspect: normalizeBannerAspect(study.coverImageAspect),
            }}
          />
        </div>
      )}
          </div>
        </main>
      )}
      </div>
    </div>
  );
}
