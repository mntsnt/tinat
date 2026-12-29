import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { QuestionAnalysisView } from "@/app/components/analytics/QuestionAnalysisView";
import type { NormalizedQuestionResponse } from "@/lib/questionAnalysis";

type Props = {
  params: Promise<{ id: string; questionId: string }>;
};

export default async function FormQuestionAnalysisPage({ params }: Props) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const { id, questionId } = await params;

  const form = await prisma.study.findUnique({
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
        },
        orderBy: { submittedAt: "desc" },
      },
    },
  });

  if (!form || !isTinatFormRecord(form)) {
    notFound();
  }

  if (form.researcherId !== session.userId) {
    redirect("/forms");
  }

  const targetQuestion = form.questions.find((q) => q.id === questionId);
  if (!targetQuestion) {
    notFound();
  }

  const normalizedResponses: NormalizedQuestionResponse[] = form.responses.map((r) => ({
    id: r.id,
    respondentCode: r.respondentCode,
    collectionMethod: r.collectionMethod,
    isGuest: r.collectionMethod === "SELF",
    submittedAt: r.submittedAt.toISOString(),
    answers: r.answers.map((a) => ({
      questionId: a.questionId,
      textValue: a.textValue,
      numberValue: a.numberValue,
    })),
  }));

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:h-[calc(100dvh-2.75rem)] lg:overflow-hidden">
      <QuestionAnalysisView
        sourceKind="form"
        parentId={form.id}
        parentTitle={form.title}
        backHref={`/forms/${form.id}/responses`}
        questionHrefPrefix={`/forms/${form.id}/responses/questions`}
        question={targetQuestion}
        allQuestions={form.questions}
        responses={normalizedResponses}
      />
    </div>
  );
}
