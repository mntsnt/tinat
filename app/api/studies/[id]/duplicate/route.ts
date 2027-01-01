import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { logActivity } from "@/lib/activityLog";

export async function POST(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const auth = await requireStudyOwnerOrAdmin(id, req);
    if (!auth.ok) return auth.response;

    const source = await prisma.study.findUnique({
      where: { id },
      include: {
        questions: {
          orderBy: { order: "asc" },
          include: {
            options: { orderBy: { order: "asc" } },
            rows: { orderBy: { order: "asc" } },
          },
        },
      },
    });

    if (!source || isTinatFormRecord(source)) {
      return jsonError("Study not found", 404);
    }

    const baseTitle = source.title.replace(/^Copy of\s+/i, "").trim();
    const copyTitle = `Copy of ${baseTitle}`.slice(0, 160);

    const cloned = await prisma.$transaction(async (tx) => {
      const createdStudy = await tx.study.create({
        data: {
          title: copyTitle,
          description: source.description,
          bannerTheme: source.bannerTheme,
          coverImageUrl: source.coverImageUrl,
          coverImageAspect: source.coverImageAspect,
          status: "DRAFT",
          fundingType: source.fundingType,
          creditPerResponse: source.creditPerResponse,
          creditBudget: 0,
          creditsSpent: 0,
          budgetCredits: 0,
          creditsPaid: 0,
          rewardCredits: source.rewardCredits,
          requiresReapproval: false,
          researcherId: auth.user.id,
          participantTarget: source.participantTarget,
          collectorsNeeded: source.collectorsNeeded,
          collectorPayType: source.collectorPayType,
          collectorPayRateCents: source.collectorPayRateCents,
          eligibilityCriteria: source.eligibilityCriteria,
          tags: source.tags,
          category: source.category,
          estimatedMinutes: source.estimatedMinutes,
          objective: source.objective,
          studyType: source.studyType,
          targetPopulation: source.targetPopulation,
          populationDescription: source.populationDescription,
          recruitmentMethod: source.recruitmentMethod,
          containsSensitiveTopics: source.containsSensitiveTopics,
          involvesMinors: source.involvesMinors,
          safetyProtocolText: source.safetyProtocolText,
          isPrivate: source.isPrivate,
          formRevision: 1,
          ethicsExempt: false,
        },
        select: {
          id: true,
          title: true,
          status: true,
        },
      });

      const idMap = new Map<string, string>();
      for (const q of source.questions) {
        const createdQuestion = await tx.question.create({
          data: {
            studyId: createdStudy.id,
            text: q.text,
            type: q.type,
            relevant: q.relevant,
            constraint: q.constraint ?? undefined,
            constraintMessage: q.constraintMessage ?? undefined,
            imageUrl: q.imageUrl,
            imageAspect: q.imageAspect,
            required: q.required,
            isSkippable: q.isSkippable,
            preferNotToAnswerEnabled: q.preferNotToAnswerEnabled,
            order: q.order,
            scaleMin: q.scaleMin,
            scaleMax: q.scaleMax,
            scaleMinLabel: q.scaleMinLabel,
            scaleMaxLabel: q.scaleMaxLabel,
            options:
              q.options.length > 0
                ? {
                    create: q.options.map((opt) => ({
                      text: opt.text,
                      value: opt.value,
                      order: opt.order,
                      imageUrl: opt.imageUrl,
                    })),
                  }
                : undefined,
            rows:
              q.rows.length > 0
                ? {
                    create: q.rows.map((row) => ({
                      text: row.text,
                      value: row.value,
                      order: row.order,
                    })),
                  }
                : undefined,
          },
          select: { id: true },
        });
        idMap.set(q.id, createdQuestion.id);
      }

      // Restore parentQuestionId links for any repeat/group questions.
      for (const q of source.questions) {
        if (!q.parentQuestionId) continue;
        const newChildId = idMap.get(q.id);
        const newParentId = idMap.get(q.parentQuestionId);
        if (newChildId && newParentId) {
          await tx.question.update({
            where: { id: newChildId },
            data: { parentQuestionId: newParentId },
          });
        }
      }

      return createdStudy;
    });

    await logActivity({
      userId: auth.user.id,
      action: "STUDY_DUPLICATED",
      resourceId: cloned.id,
      resourceType: "Study",
      description: `Duplicated study ${source.id} into draft ${cloned.id}`,
    });

    return NextResponse.json({ study: cloned }, { status: 201 });
  } catch (error) {
    console.error("POST /api/studies/[id]/duplicate error:", error);
    return jsonError("Could not duplicate study", 500);
  }
}
