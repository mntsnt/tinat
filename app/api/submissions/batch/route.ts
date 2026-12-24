import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { getOrCreateParticipantLink } from "@/lib/identity/linkService";

type BatchSubmission = {
  submissionUuid?: unknown;
  submissionKey?: unknown;
  studyId?: unknown;
  collectionMethod?: unknown;
  language?: unknown;
  answers?: unknown;
  startedAt?: unknown;
  completedAt?: unknown;
  durationSeconds?: unknown;
  deviceMetadata?: unknown;
};

function uuidV4(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let body: { submissions?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }
  if (!Array.isArray(body.submissions) || body.submissions.length === 0) {
    return NextResponse.json({ error: "submissions must be a non-empty array." }, { status: 400 });
  }
  if (body.submissions.length > 500) {
    return NextResponse.json({ error: "A batch may contain at most 500 submissions." }, { status: 400 });
  }

  const results: Array<{ submissionUuid: string; status: "synced" | "duplicate" | "error"; responseId?: string; error?: string }> = [];

  for (const raw of body.submissions as BatchSubmission[]) {
    const submissionUuid = typeof raw.submissionUuid === "string" ? raw.submissionUuid.trim() : "";
    if (!uuidV4(submissionUuid)) {
      results.push({ submissionUuid: submissionUuid || "invalid", status: "error", error: "submissionUuid must be a UUIDv4." });
      continue;
    }
    const studyId = typeof raw.studyId === "string" ? raw.studyId : "";
    if (!studyId) {
      results.push({ submissionUuid, status: "error", error: "studyId is required." });
      continue;
    }
    if (!Array.isArray(raw.answers)) {
      results.push({ submissionUuid, status: "error", error: "answers must be an array." });
      continue;
    }

    try {
      const existing = await prisma.response.findFirst({
        where: { OR: [{ submissionUuid }, ...(typeof raw.submissionKey === "string" && raw.submissionKey ? [{ submissionKey: raw.submissionKey }] : [])] },
        select: { id: true },
      });
      if (existing) {
        results.push({ submissionUuid, status: "duplicate", responseId: existing.id });
        continue;
      }

      const assignment = await prisma.studyDataCollector.findUnique({
        where: { studyId_userId: { studyId, userId: auth.user.id } },
        select: { id: true },
      });
      if (!assignment) {
        results.push({ submissionUuid, status: "error", error: "Enumerator is not assigned to this study." });
        continue;
      }

      const result = await prisma.$transaction(async (tx) => {
        const study = await tx.study.findUnique({
          where: { id: studyId },
          include: { questions: { select: { id: true } } },
        });
        if (!study) throw new Error("Study not found.");

        const validQuestionIds = new Set(study.questions.map((question) => question.id));
        const answers = raw.answers as unknown[];
        const sanitizedAnswers = answers.filter((answer): answer is { questionId: string; textValue?: string | null; numberValue?: number | null } => {
          if (!answer || typeof answer !== "object") return false;
          const questionId = (answer as { questionId?: unknown }).questionId;
          return typeof questionId === "string" && validQuestionIds.has(questionId);
        }).map((answer) => ({
          questionId: answer.questionId,
          textValue: typeof answer.textValue === "string" ? answer.textValue : null,
          numberValue: typeof answer.numberValue === "number" && Number.isFinite(answer.numberValue) ? answer.numberValue : null,
        }));

        const anonParticipant = await tx.user.create({
          data: {
            name: "Coded Participant",
            email: `anon-${submissionUuid}@tinat.app`,
            passwordHash: "NONE",
            role: "PARTICIPANT",
          },
        });
        const { respondentCode } = await getOrCreateParticipantLink({ userId: anonParticipant.id, studyId, tx });
        const startedAt = typeof raw.startedAt === "string" ? new Date(raw.startedAt) : null;
        const completedAt = typeof raw.completedAt === "string" ? new Date(raw.completedAt) : null;
        const response = await tx.response.create({
          data: {
            studyId,
            respondentCode,
            language: typeof raw.language === "string" ? raw.language.slice(0, 10) : "en",
            collectionMethod: "FIELD_COLLECTED",
            collectorId: auth.user.id,
            submissionUuid,
            submissionKey: typeof raw.submissionKey === "string" && raw.submissionKey.trim() ? raw.submissionKey.trim() : submissionUuid,
            startedAt: startedAt && !Number.isNaN(startedAt.getTime()) ? startedAt : undefined,
            completedAt: completedAt && !Number.isNaN(completedAt.getTime()) ? completedAt : undefined,
            durationSeconds: typeof raw.durationSeconds === "number" && Number.isFinite(raw.durationSeconds) && raw.durationSeconds >= 0 ? Math.floor(raw.durationSeconds) : undefined,
            deviceMetadata: raw.deviceMetadata && typeof raw.deviceMetadata === "object" ? raw.deviceMetadata as object : undefined,
            answers: { create: sanitizedAnswers },
          },
        });
        return response;
      });
      results.push({ submissionUuid, status: "synced", responseId: result.id });
    } catch (error) {
      results.push({ submissionUuid, status: "error", error: error instanceof Error ? error.message : "Submission failed." });
    }
  }

  return NextResponse.json({
    success: results.every((result) => result.status !== "error"),
    results,
  }, { status: results.some((result) => result.status === "error") ? 207 : 200 });
}
