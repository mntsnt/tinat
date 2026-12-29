import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { QuestionAnalysisView } from "@/app/components/analytics/QuestionAnalysisView";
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

  const study = await prisma.study.findUnique({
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
    },
  });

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
  );
}
