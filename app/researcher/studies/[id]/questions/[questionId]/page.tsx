import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { QuestionAnalysisView } from "@/app/components/analytics/QuestionAnalysisView";
import { StudyDetailSidebar } from "../../StudyDetailSidebar";
import { ThemeToggle } from "@/app/components/ThemeToggle";
import { DashboardNotificationBell } from "@/app/components/layout/DashboardNotificationBell";
import type { NormalizedQuestionResponse } from "@/lib/questionAnalysis";

type Props = {
  params: Promise<{ id: string; questionId: string }>;
};

export default async function StudyQuestionAnalysisPage({ params }: Props) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { id, questionId } = await params;

  const [study, researcher] = await Promise.all([
    prisma.study.findUnique({
      where: { id },
      include: {
        questions: {
          include: {
            options: { orderBy: { order: "asc" } },
            rows: { orderBy: { order: "asc" } },
          },
          orderBy: { order: "asc" },
        },
        responses: {
          include: {
            answers: true,
            collector: { select: { name: true } },
          },
          orderBy: { submittedAt: "desc" },
        },
        dataCollectors: { select: { id: true } },
        _count: {
          select: {
            comments: true,
          },
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true, email: true, avatarUrl: true },
    }),
  ]);

  if (!study) {
    notFound();
  }

  if (isTinatFormRecord(study)) {
    redirect(`/forms/${study.id}/responses/questions/${questionId}`);
  }

  if (study.researcherId !== session.userId) {
    redirect("/researcher");
  }

  const targetQuestion = study.questions.find((q) => q.id === questionId);
  if (!targetQuestion) {
    notFound();
  }

  const normalizedResponses: NormalizedQuestionResponse[] = study.responses.map((r) => ({
    id: r.id,
    respondentCode: r.respondentCode,
    collectionMethod: r.collectionMethod,
    reviewStatus: r.reviewStatus,
    collectorName: r.collector?.name ?? null,
    submittedAt: r.submittedAt.toISOString(),
    answers: r.answers.map((a) => ({
      questionId: a.questionId,
      textValue: a.textValue,
      numberValue: a.numberValue,
    })),
  }));

  return (
    <div className="h-full w-full flex flex-col md:flex-row overflow-hidden bg-background">
      <StudyDetailSidebar
        studyId={study.id}
        studyTitle={study.title}
        studyStatus={study.status}
        category={study.category}
        activeView="responses"
        totalResponses={study.responses.length}
        totalCollectors={study.dataCollectors?.length ?? 0}
        totalComments={study._count.comments}
        userName={researcher?.name || "Researcher"}
        userEmail={researcher?.email || undefined}
        avatarUrl={researcher?.avatarUrl || undefined}
      />

      <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
        <header className="hidden md:flex sticky top-0 z-40 shrink-0 h-14 border-b border-border bg-card/95 backdrop-blur-md px-4 sm:px-6 items-center justify-end gap-4">
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <ThemeToggle />
            <DashboardNotificationBell />
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden bg-muted/10 flex flex-col">
          <QuestionAnalysisView
            sourceKind="study"
            parentId={study.id}
            parentTitle={study.title}
            backHref={`/researcher/studies/${study.id}?view=responses`}
            questionHrefPrefix={`/researcher/studies/${study.id}/questions`}
            question={targetQuestion}
            allQuestions={study.questions}
            responses={normalizedResponses}
          />
        </main>
      </div>
    </div>
  );
}
