import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import { prisma } from "@/lib/prisma";
import { generateRespondentCode, getOrCreateParticipantLink, getRespondentCode } from "@/lib/identity/linkService";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { getVisibleFormQuestions } from "@/lib/forms/skipLogic";
import { parseNonNegativeNumber } from "@/lib/nonNegativeNumber";

function buildFormAnswerRows(
  questions: Array<{ id: string; type: string }>,
  answers: Record<string, unknown>,
  responseId: string
) {
  const rows: Array<{
    responseId: string;
    questionId: string;
    textValue: string | null;
    numberValue: number | null;
  }> = [];

  for (const q of questions) {
    const rawVal = answers[q.id];
    if (rawVal === undefined || rawVal === null || rawVal === "") continue;

    let textValue: string | null = null;
    let numberValue: number | null = null;

    if (q.type === "NUMBER") {
      const parsed = parseNonNegativeNumber(rawVal);
      if (parsed !== null) {
        numberValue = parsed;
        textValue = String(parsed);
      }
    } else if (Array.isArray(rawVal)) {
      textValue = rawVal.join(", ");
    } else if (typeof rawVal === "number") {
      numberValue = rawVal;
      textValue = String(rawVal);
    } else if (typeof rawVal === "boolean") {
      textValue = rawVal ? "Yes" : "No";
    } else {
      textValue = String(rawVal).trim();
      const parsedNum = Number(textValue);
      if (!isNaN(parsedNum) && q.type === "LINEAR_SCALE") {
        numberValue = parsedNum;
      }
    }

    rows.push({
      responseId,
      questionId: q.id,
      textValue,
      numberValue,
    });
  }

  return rows;
}

export async function POST(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const rateCheck = checkRateLimit(req, "SUBMISSION");
    if (!rateCheck.allowed) return rateCheck.response;

    const { id } = await props.params;
    const body = await req.json();
    const { answers, submissionKey, formRevision } = body;
    const responseLanguage = typeof body?.language === "string" ? body.language.slice(0, 10) : "en";

    if (!answers || typeof answers !== "object") {
      return NextResponse.json({ error: "Answers payload is required" }, { status: 400 });
    }

    const form = await prisma.study.findUnique({
      where: { id },
      include: {
        questions: {
          orderBy: { order: "asc" },
        },
      },
    });

    if (!form || !isTinatFormRecord(form)) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (form.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "This form is closed and is no longer accepting responses." },
        { status: 400 }
      );
    }

    if (typeof submissionKey === "string" && submissionKey.trim()) {
      const existing = await prisma.response.findUnique({
        where: { submissionKey: submissionKey.trim() },
      });
      if (existing) {
        return NextResponse.json({ success: true, responseId: existing.id, duplicate: true, isGuest: true });
      }
    }

    if (typeof formRevision === "string" && formRevision.trim()) {
      const cachedRevision = new Date(formRevision);
      if (!Number.isNaN(cachedRevision.getTime()) && form.updatedAt.getTime() > cachedRevision.getTime()) {
        return NextResponse.json({
          error: "This form changed after it was downloaded. Refresh and re-enter the response.",
          code: "FORM_CHANGED",
        }, { status: 409 });
      }
    }

    // Evaluate skip logic server-side so hidden questions are neither required nor persisted.
    const visibleQuestions = getVisibleFormQuestions(
      form.questions,
      answers as Record<string, unknown>
    );

    // Validate required and numeric questions (visible questions only)
    for (const q of visibleQuestions) {
      const val = (answers as Record<string, unknown>)[q.id];
      const isEmpty =
        val === undefined ||
        val === null ||
        (typeof val === "string" && val.trim() === "") ||
        (Array.isArray(val) && val.length === 0);

      if (q.required && isEmpty) {
        return NextResponse.json(
          { error: `Question "${q.text}" is required.` },
          { status: 400 }
        );
      }

      if (!isEmpty && q.type === "NUMBER" && parseNonNegativeNumber(val) === null) {
        return NextResponse.json(
          { error: `Question "${q.text}" must be 0 or greater.` },
          { status: 400 }
        );
      }
    }

    // Determine respondent identity without creating synthetic User accounts for guests
    const session = await getSession();
    const signedInUserId = session?.userId ?? null;
    const isGuest = !signedInUserId;

    if (signedInUserId) {
      const existingCode = await getRespondentCode({ userId: signedInUserId, studyId: form.id });

      if (existingCode) {
        const existing = await prisma.response.findUnique({
          where: { respondentCode: existingCode },
          include: { answers: true },
        });

        if (existing) {
          // Update existing submission
          await prisma.$transaction(async (tx) => {
            await tx.answer.deleteMany({
              where: { responseId: existing.id },
            });

            const rows = buildFormAnswerRows(visibleQuestions, answers as Record<string, unknown>, existing.id);
            if (rows.length > 0) {
              await tx.answer.createMany({ data: rows });
            }

            await tx.response.update({
              where: { id: existing.id },
              data: { submittedAt: new Date() },
            });
          });

          return NextResponse.json({
            success: true,
            responseId: existing.id,
            updated: true,
            isGuest: false,
          });
        }
      }
    }

    // Create fresh response using unguessable respondentCode
    const createdResponse = await prisma.$transaction(async (tx) => {
      const respondentCode = signedInUserId
        ? (
            await getOrCreateParticipantLink({
              userId: signedInUserId,
              studyId: form.id,
              tx,
            })
          ).respondentCode
        : generateRespondentCode();

      const resp = await tx.response.create({
        data: {
          studyId: form.id,
          respondentCode,
          language: responseLanguage,
          collectionMethod: "SELF",
          submissionKey: typeof submissionKey === "string" && submissionKey.trim() ? submissionKey.trim() : undefined,
        },
      });

      const rows = buildFormAnswerRows(visibleQuestions, answers as Record<string, unknown>, resp.id);
      if (rows.length > 0) {
        await tx.answer.createMany({ data: rows });
      }

      return resp;
    });

    return NextResponse.json({
      success: true,
      responseId: createdResponse.id,
      isGuest,
    });
  } catch (error) {
    console.error("Submit form response error:", error);
    return NextResponse.json({ error: "Failed to submit response." }, { status: 500 });
  }
}
