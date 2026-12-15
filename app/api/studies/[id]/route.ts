import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  requireDataDeletionAdmin,
  requireStudyOwnerOrAdmin,
  verifyAdminReauth,
} from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { logActivity } from "@/lib/activityLog";
import { isTinatFormRecord } from "@/lib/forms/classification";
import { recordPublicStudyPublication } from "@/lib/platformEmailNotifications";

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
          include: { options: { orderBy: { order: "asc" } } },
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
    const updateData: any = {};

    if (body.title !== undefined && typeof body.title === "string" && body.title.trim()) {
      updateData.title = body.title.trim();
    }
    if (body.description !== undefined) {
      updateData.description = body.description ? String(body.description).trim() : null;
    }
    if (body.objective !== undefined) {
      updateData.objective = body.objective ? String(body.objective).trim() : null;
    }
    if (body.category !== undefined) {
      updateData.category = body.category ? String(body.category).trim() : null;
    }
    if (body.targetPopulation !== undefined) {
      updateData.targetPopulation = body.targetPopulation ? String(body.targetPopulation).trim() : null;
    }
    if (body.estimatedMinutes !== undefined) {
      const minutes = Number(body.estimatedMinutes);
      if (!isNaN(minutes) && minutes > 0) {
        updateData.estimatedMinutes = minutes;
      }
    }
    if (body.participantTarget !== undefined) {
      const target = Number(body.participantTarget);
      if (!isNaN(target) && target >= 0) {
        updateData.participantTarget = target;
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
    if (["16:9", "1:1", "4:3", "3:4"].includes(body.coverImageAspect)) {
      updateData.coverImageAspect = body.coverImageAspect;
    }

    const updatedStudy = await prisma.study.update({
      where: { id },
      data: updateData,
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

    if (!auth.isOwner) {
      const deletionAdmin = await requireDataDeletionAdmin(req);
      if (!deletionAdmin.ok) return deletionAdmin.response;
      const body = await req.json().catch(() => ({}));
      const reauth = await verifyAdminReauth(deletionAdmin.user, req, body);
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
