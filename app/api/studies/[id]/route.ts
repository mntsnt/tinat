import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireUser,
  requireDataDeletionAdmin,
  requireStudyOwnerOrAdmin,
  verifyAdminDeletePassword,
} from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { logActivity } from "@/lib/activityLog";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { recordPublicStudyPublication } from "@/lib/platformEmailNotifications";
import { QuestionType } from "@/generated/prisma/client";
import { isStudyBannerTheme, normalizeBannerAspect } from "@/lib/studyBanners";

export async function GET(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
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
        _count: {
          select: { responses: true, questions: true },
        },
      },
    });

    if (!study || isTinatFormRecord(study)) {
      return jsonError("Study not found", 404);
    }

    if (study.status === "DRAFT") {
      const auth = await requireStudyOwnerOrAdmin(id, req);
      if (!auth.ok) return auth.response;
    } else if (study.isPrivate) {
      const auth = await requireUser(req);
      if (!auth.ok) return auth.response;

      const isOwnerOrAdmin =
        study.researcherId === auth.user.id || auth.user.role === "ADMIN";
      if (!isOwnerOrAdmin) {
        const assignment = await prisma.study.findFirst({
          where: {
            id,
            OR: [
              { assignedParticipants: { some: { userId: auth.user.id } } },
              { dataCollectors: { some: { userId: auth.user.id } } },
            ],
          },
          select: { id: true },
        });
        if (!assignment) return jsonError("Study not found", 404);
      }
    }

    return NextResponse.json({ study });
  } catch (error) {
    console.error("GET study error:", error);
    return jsonError("Internal error", 500);
  }
}

export async function PATCH(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const auth = await requireStudyOwnerOrAdmin(id, req);
    if (!auth.ok) return auth.response;

    const body = await req.json();
    const existingStudy = await prisma.study.findUnique({
      where: { id },
      select: {
        status: true,
        _count: { select: { responses: true } },
      },
    });
    if (!existingStudy) return jsonError("Study not found", 404);

    if (body.questions !== undefined && !Array.isArray(body.questions)) {
      return jsonError("Invalid question data", 400);
    }
    if (Array.isArray(body.questions)) {
      if (existingStudy.status !== "DRAFT") {
        return jsonError("Questions can only be edited while a study is a draft", 409);
      }
      if (existingStudy._count.responses > 0) {
        return jsonError("Questions cannot be changed after responses have been collected", 409);
      }
      for (const question of body.questions) {
        if (
          !question ||
          typeof question !== "object" ||
          typeof question.text !== "string" ||
          !Object.values(QuestionType).includes(question.type)
        ) {
          return jsonError("Invalid question data", 400);
        }
        if (
          (question.options !== undefined && !Array.isArray(question.options)) ||
          (question.rows !== undefined && !Array.isArray(question.rows))
        ) {
          return jsonError("Invalid question options or rows", 400);
        }
        if (
          (Array.isArray(question.options) && question.options.some((option: unknown) => typeof option !== "string")) ||
          (Array.isArray(question.rows) && question.rows.some((row: unknown) => typeof row !== "string"))
        ) {
          return jsonError("Invalid question options or rows", 400);
        }
      }
    }

    const updateData: any = {};
    if (body.title !== undefined && typeof body.title === "string") {
      const trimmedTitle = body.title.trim();
      if (trimmedTitle) {
        updateData.title = trimmedTitle;
      } else if (body.saveAsDraft === true && existingStudy.status === "DRAFT") {
        updateData.title = "Untitled study";
      }
    }
    if (body.description !== undefined) {
      updateData.description = body.description ? String(body.description).trim() : null;
    }
    if (body.objective !== undefined) {
      updateData.objective = body.objective ? String(body.objective).trim() : null;
    }
    if (body.populationDescription !== undefined) {
      updateData.populationDescription = body.populationDescription ? String(body.populationDescription).trim() : null;
    }
    if (body.recruitmentMethod !== undefined) {
      updateData.recruitmentMethod = body.recruitmentMethod ? String(body.recruitmentMethod).trim() : null;
    }
    if (body.containsSensitiveTopics !== undefined) {
      updateData.containsSensitiveTopics = Boolean(body.containsSensitiveTopics);
    }
    if (body.safetyProtocolText !== undefined) {
      updateData.safetyProtocolText = body.safetyProtocolText ? String(body.safetyProtocolText).trim() : null;
    }
    if (body.category !== undefined) {
      updateData.category = body.category ? String(body.category).trim() : null;
    }
    if (body.targetPopulation !== undefined) {
      updateData.targetPopulation = body.targetPopulation ? String(body.targetPopulation).trim() : null;
    }
    if (body.estimatedMinutes !== undefined) {
      const minutes = Number(body.estimatedMinutes);
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
        return jsonError("Estimated time must be a whole number between 1 and 120 minutes", 400);
      }
      updateData.estimatedMinutes = minutes;
    }
    if (body.participantTarget !== undefined) {
      const target = Number(body.participantTarget);
      if (!Number.isInteger(target) || target < 0) return jsonError("Participant target must be a non-negative integer", 400);
      updateData.participantTarget = target;
    }
    if (body.collectorsNeeded !== undefined) {
      const collectors = Number(body.collectorsNeeded);
      if (!Number.isSafeInteger(collectors) || collectors < 0) return jsonError("Collector count must be a non-negative integer", 400);
      updateData.collectorsNeeded = collectors;
    }
    if (body.collectorPayRateCents !== undefined) {
      const rate = Number(body.collectorPayRateCents);
      if (!Number.isSafeInteger(rate) || rate < 0) return jsonError("Collector pay rate must be a non-negative integer", 400);
      updateData.collectorPayRateCents = rate;
    }
    if (body.collectorPayType !== undefined) {
      if (body.collectorPayType === "FIXED" || body.collectorPayType === "PER_RESPONSE") {
        updateData.collectorPayType = body.collectorPayType;
      } else if (body.collectorPayType === null) {
        updateData.collectorPayType = null;
      } else {
        return jsonError("Invalid collector pay type", 400);
      }
    }
    if (body.isPrivate !== undefined) {
      updateData.isPrivate = Boolean(body.isPrivate);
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

    if (body.bannerTheme !== undefined) {
      if (!isStudyBannerTheme(body.bannerTheme)) return jsonError("Choose a valid study banner", 400);
      updateData.bannerTheme = body.bannerTheme;
    }

    const updatedStudy = await prisma.$transaction(async (tx) => {
      const updated = await tx.study.update({
        where: { id },
        data: updateData,
      });

      if (Array.isArray(body.questions)) {
        await tx.question.deleteMany({ where: { studyId: id } });
        for (const [index, question] of body.questions.entries()) {
          await tx.question.create({
            data: {
              studyId: id,
              text: question.text.trim(),
              type: question.type,
              required: question.required !== false,
              order: index,
              imageUrl: typeof question.imageUrl === "string" && question.imageUrl.startsWith("data:image/") ? question.imageUrl : null,
              imageAspect: ["16:9", "1:1", "4:3", "3:4"].includes(question.imageAspect) ? question.imageAspect : "4:3",
              scaleMin: Number.isSafeInteger(question.scaleMin) ? question.scaleMin : null,
              scaleMax: Number.isSafeInteger(question.scaleMax) ? question.scaleMax : null,
              scaleMinLabel: typeof question.scaleMinLabel === "string" && question.scaleMinLabel.trim() ? question.scaleMinLabel.trim() : null,
              scaleMaxLabel: typeof question.scaleMaxLabel === "string" && question.scaleMaxLabel.trim() ? question.scaleMaxLabel.trim() : null,
              options: {
                create: (Array.isArray(question.options) ? question.options : [])
                  .filter((option: unknown): option is string => typeof option === "string" && Boolean(option.trim()))
                  .map((option: string, optionIndex: number) => ({
                    text: option.trim(),
                    value: option.trim(),
                    order: optionIndex,
                  })),
              },
              rows: {
                create: (Array.isArray(question.rows) ? question.rows : [])
                  .filter((row: unknown): row is string => typeof row === "string" && Boolean(row.trim()))
                  .map((row: string, rowIndex: number) => ({
                    text: row.trim(),
                    value: row.trim(),
                    order: rowIndex,
                  })),
              },
            },
          });
        }
      }
      return tx.study.findUniqueOrThrow({
        where: { id: updated.id },
        include: {
          questions: {
            select: { id: true, order: true, text: true },
            orderBy: { order: "asc" },
          },
        },
      });
    });

    await logActivity({
      userId: auth.user.id,
      action: "STUDY_UPDATED",
      description: `Updated study settings: ${updatedStudy.title}`,
    });

    if (updatedStudy.status === "ACTIVE" && !updatedStudy.isPrivate) {
      await recordPublicStudyPublication(updatedStudy.id, auth.user.id);
    }

    return NextResponse.json({
      success: true,
      message: "Study settings updated successfully",
      study: updatedStudy,
    });
  } catch (error) {
    console.error("PATCH study error:", error);
    return jsonError("Failed to update study settings", 500);
  }
}

export async function DELETE(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    const auth = await requireStudyOwnerOrAdmin(id, req);
    if (!auth.ok) return auth.response;

    if (auth.isAdmin) {
      const deletionAdmin = await requireDataDeletionAdmin(req);
      if (!deletionAdmin.ok) return deletionAdmin.response;
      const body = await req.json().catch(() => ({}));
      const reauth = verifyAdminDeletePassword(req, body);
      if (!reauth.ok) return reauth.response;
    }

    const deletionStatus = await prisma.$transaction(async (tx) => {
      const consentForms = await tx.consentForm.findMany({
        where: { studyId: id },
        select: { id: true },
      });
      if (consentForms.length > 0) {
        const retainedConsentCount = await tx.consentRecord.count({
          where: { consentFormId: { in: consentForms.map((form) => form.id) } },
        });
        if (retainedConsentCount > 0) return "retained_consent" as const;
      }

      const [payments, payouts, fundingVerifications, ledgerJournals] = await Promise.all([
        tx.studyPayment.count({ where: { studyId: id } }),
        tx.collectorPayout.count({ where: { studyId: id } }),
        tx.collectorFundingVerification.count({ where: { studyId: id } }),
        tx.ledgerJournal.count({ where: { studyId: id } }),
      ]);
      if (payments + payouts + fundingVerifications + ledgerJournals > 0) {
        return "financial_history" as const;
      }

      // Disconnect any AI conversations referencing this study.
      await tx.aIConversation.updateMany({
        where: { studyId: id },
        data: { studyId: null },
      });

      // Delete the study (cascades to questions, options, responses, answers, etc.)
      await tx.study.delete({
        where: { id },
      });

      await tx.activityLog.create({
        data: {
          userId: auth.user.id,
          action: "STUDY_DELETED",
          description: `Deleted study: ${auth.study.title}`,
          resourceId: id,
          resourceType: "Study",
        },
      });
      return "deleted" as const;
    });

    if (deletionStatus === "retained_consent") {
      return jsonError(
        "Study cannot be deleted because consent records must be retained.",
        409
      );
    }
    if (deletionStatus === "financial_history") {
      return jsonError(
        "Study cannot be deleted because payment, payout, or credit-ledger records must be retained.",
        409
      );
    }

    return NextResponse.json({
      success: true,
      message: "Study deleted successfully",
    });
  } catch (error) {
    console.error("DELETE study error:", error);
    return jsonError("Failed to delete study", 500);
  }
}
