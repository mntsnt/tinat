import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import type { QuestionType } from "@/generated/prisma/client";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { parseFormSkipRule, serializeFormSkipRule } from "@/lib/forms/skipLogic";
import { normalizeBannerAspect } from "@/lib/studyBanners";

export async function GET(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await props.params;

    const form = await prisma.study.findUnique({
      where: { id },
      include: {
        questions: {
          include: {
            options: { orderBy: { order: "asc" } },
          },
          orderBy: { order: "asc" },
        },
        _count: {
          select: {
            responses: true,
          },
        },
      },
    });

    if (!form || !isTinatFormRecord(form)) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (form.researcherId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    return NextResponse.json({ form });
  } catch (error) {
    console.error("Fetch form details error:", error);
    return NextResponse.json({ error: "Failed to load form" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await props.params;
    const body = await req.json();

    const existingForm = await prisma.study.findUnique({
      where: { id },
      include: {
        questions: {
          include: { options: { orderBy: { order: "asc" } } },
          orderBy: { order: "asc" },
        },
        _count: {
          select: { responses: true },
        },
      },
    });

    if (!existingForm || !isTinatFormRecord(existingForm)) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (existingForm.researcherId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const saveAsDraft =
      body.saveAsDraft === true &&
      existingForm.status === "DRAFT" &&
      (body.status === undefined || body.status === "DRAFT");
    if (body.questions !== undefined && !Array.isArray(body.questions)) {
      return NextResponse.json({ error: "Invalid form questions." }, { status: 400 });
    }

    const questions = Array.isArray(body.questions) ? body.questions : existingForm.questions;
    const title = typeof body.title === "string" ? body.title.trim() : existingForm.title;
    const validQuestionTypes = new Set([
      "SHORT_TEXT",
      "LONG_TEXT",
      "SINGLE_CHOICE",
      "MULTIPLE_CHOICE",
      "NUMBER",
      "YES_NO",
      "DATE",
      "DROPDOWN",
      "LINEAR_SCALE",
    ]);

    if (!saveAsDraft) {
      if (!title) {
        return NextResponse.json({ error: "Form title is required." }, { status: 400 });
      }
      if (questions.length === 0) {
        return NextResponse.json({ error: "Please add at least one question to your form." }, { status: 400 });
      }
    }

    for (const question of questions) {
      if (
        !question ||
        typeof question !== "object" ||
        typeof question.text !== "string" ||
        !validQuestionTypes.has(question.type)
      ) {
        return NextResponse.json({ error: "Invalid question data." }, { status: 400 });
      }
      if (!saveAsDraft && !question.text.trim()) {
        return NextResponse.json({ error: "Every question must have question text." }, { status: 400 });
      }
      if (question.options !== undefined && !Array.isArray(question.options)) {
        return NextResponse.json({ error: "Invalid question options." }, { status: 400 });
      }
      if (
        Array.isArray(body.questions) &&
        Array.isArray(question.options) &&
        question.options.some((option: unknown) => typeof option !== "string")
      ) {
        return NextResponse.json({ error: "Invalid question options." }, { status: 400 });
      }
      const optionTexts = Array.isArray(question.options)
        ? question.options.map((option: unknown) =>
            typeof option === "string"
              ? option
              : option && typeof option === "object" && "text" in option && typeof option.text === "string"
                ? option.text
                : ""
          )
        : [];
      if (
        !saveAsDraft &&
        ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(question.type) &&
        (optionTexts.length === 0 || optionTexts.some((option: string) => !option.trim()))
      ) {
        return NextResponse.json({ error: "Every choice question needs at least one option." }, { status: 400 });
      }
    }

    const updateData: any = {};
    if (typeof body.title === "string") {
      updateData.title = title || (saveAsDraft ? "Untitled Form" : title);
    }
    if (typeof body.description === "string") {
      updateData.description = body.description.trim() || null;
    }
    if (
      typeof body.coverImageUrl === "string" &&
      (body.coverImageUrl.startsWith("data:image/") || body.coverImageUrl.startsWith("/") || body.coverImageUrl.startsWith("http"))
    ) {
      updateData.coverImageUrl = body.coverImageUrl;
    } else if (body.coverImageUrl === null) {
      updateData.coverImageUrl = null;
    }
    if (body.coverImageAspect !== undefined) {
      updateData.coverImageAspect = normalizeBannerAspect(body.coverImageAspect);
    }

    if (Array.isArray(body.questions)) {
      const hasResponses = existingForm._count.responses > 0;
      const serializedExisting = JSON.stringify(
        existingForm.questions.map((q) => ({
          text: q.text.trim(),
          type: q.type,
          required: Boolean(q.required),
          relevant: q.relevant || null,
          options: q.options.map((opt) => opt.text.trim()),
        }))
      );
      const serializedIncoming = JSON.stringify(
        body.questions.map((q: any, idx: number) => ({
          text: String(q.text || "").trim(),
          type: validQuestionTypes.has(q.type) ? q.type : "SHORT_TEXT",
          required: Boolean(q.required),
          relevant:
            serializeFormSkipRule(q.skipRule, idx) ??
            (typeof q.relevant === "string"
              ? serializeFormSkipRule(parseFormSkipRule(q.relevant, idx), idx)
              : null),
          options:
            q.type === "YES_NO"
              ? ["Yes", "No"]
              : Array.isArray(q.options)
                ? q.options
                    .filter((opt: unknown) => typeof opt === "string" && opt.trim())
                    .map((opt: string) => opt.trim())
                : [],
        }))
      );

      if (hasResponses && serializedExisting !== serializedIncoming) {
        return NextResponse.json(
          { error: "Questions cannot be changed after responses have been collected." },
          { status: 409 }
        );
      }

      if (!hasResponses) {
        await prisma.$transaction(async (tx) => {
          await tx.question.deleteMany({ where: { studyId: id } });
          await tx.question.createMany({
            data: body.questions.map((q: any, idx: number) => ({
              studyId: id,
              text: String(q.text || "").trim(),
              type: ([
                "SHORT_TEXT", "LONG_TEXT", "SINGLE_CHOICE", "MULTIPLE_CHOICE", "NUMBER",
                "YES_NO", "DATE", "DROPDOWN", "LINEAR_SCALE",
              ].includes(q.type) ? q.type : "SHORT_TEXT") as QuestionType,
              required: Boolean(q.required),
              relevant:
                serializeFormSkipRule(q.skipRule, idx) ??
                (typeof q.relevant === "string"
                  ? serializeFormSkipRule(parseFormSkipRule(q.relevant, idx), idx)
                  : null),
              order: idx,
              scaleMin: q.type === "LINEAR_SCALE" ? Number(q.scaleMin) || 1 : null,
              scaleMax: q.type === "LINEAR_SCALE" ? Number(q.scaleMax) || 5 : null,
              scaleMinLabel: q.type === "LINEAR_SCALE" ? String(q.scaleMinLabel || "") : null,
              scaleMaxLabel: q.type === "LINEAR_SCALE" ? String(q.scaleMaxLabel || "") : null,
              imageUrl: typeof q.imageUrl === "string" && q.imageUrl.startsWith("data:image/") ? q.imageUrl : null,
              imageAspect: ["16:9", "1:1", "4:3", "3:4"].includes(q.imageAspect) ? q.imageAspect : "4:3",
            })),
          });
          const createdQuestions = await tx.question.findMany({
            where: { studyId: id },
            orderBy: { order: "asc" },
          });
          for (let idx = 0; idx < createdQuestions.length; idx++) {
            const q = body.questions[idx];
            const choices = Array.isArray(q.options) ? q.options.filter((option: unknown) => typeof option === "string" && String(option).trim()) : [];
            if (q.type === "YES_NO") choices.splice(0, choices.length, "Yes", "No");
            if (choices.length > 0) {
              await tx.questionOption.createMany({
                data: choices.map((option: string, optionIndex: number) => ({
                  questionId: createdQuestions[idx].id,
                  text: option.trim(),
                  value: option.trim(),
                  order: optionIndex,
                  imageUrl: Array.isArray(q.optionImages) && typeof q.optionImages[optionIndex] === "string" && q.optionImages[optionIndex].startsWith("data:image/")
                    ? q.optionImages[optionIndex]
                    : null,
                })),
              });
            }
          }
        });
      }
    }
    if (body.status && ["ACTIVE", "PAUSED"].includes(body.status)) {
      updateData.status = body.status;
    }

    const updated = await prisma.study.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({ success: true, form: updated });
  } catch (error) {
    console.error("Update form error:", error);
    return NextResponse.json({ error: "Failed to update form" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(req);
    if (!auth.ok) return auth.response;

    const { id } = await props.params;

    const existingForm = await prisma.study.findUnique({
      where: { id },
    });

    if (!existingForm || !isTinatFormRecord(existingForm)) {
      return NextResponse.json({ error: "Form not found" }, { status: 404 });
    }

    if (existingForm.researcherId !== auth.user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const consentForms = await prisma.consentForm.findMany({
      where: { studyId: id },
      select: { id: true },
    });
    if (consentForms.length > 0) {
      const retainedConsentCount = await prisma.consentRecord.count({
        where: { consentFormId: { in: consentForms.map((form) => form.id) } },
      });
      if (retainedConsentCount > 0) {
        return NextResponse.json(
          { error: "Form cannot be deleted because consent records must be retained." },
          { status: 409 }
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      // Disconnect any AI conversations referencing this form.
      await tx.aIConversation.updateMany({
        where: { studyId: id },
        data: { studyId: null },
      });

      // Delete the form (study row).
      await tx.study.delete({
        where: { id },
      });
    });

    return NextResponse.json({ success: true, message: "Form deleted successfully" });
  } catch (error) {
    console.error("Delete form error:", error);
    return NextResponse.json({ error: "Failed to delete form" }, { status: 500 });
  }
}
