import { NextResponse } from "next/server";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { FEATURES } from "@/lib/config/features";
import { canPublishStudyWithOptionalEthics } from "@/lib/ethics/service";
import { checkResearcherPublishAgreements } from "@/lib/governance/policies";
import { calculateCollectorBudgetCents } from "@/lib/payments/collectorCompensation";
import { recordPublicStudyPublication } from "@/lib/platformEmailNotifications";

const allowedStatuses = ["ACTIVE", "PAUSED", "COMPLETED"] as const;
type AllowedStatus = (typeof allowedStatuses)[number];

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const auth = await requireStudyOwnerOrAdmin(id, request);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const body = await request.json();
    const status = body?.status as string;
    const switchToFree = Boolean(body?.switchToFree);
    const newCreditPerResponse = body?.creditPerResponse !== undefined ? Number(body.creditPerResponse) : undefined;
    const newCreditBudget = body?.creditBudget !== undefined ? Number(body.creditBudget) : undefined;

    if (status && !allowedStatuses.includes(status as AllowedStatus)) {
      return NextResponse.json(
        { error: "Invalid study status." },
        { status: 400 }
      );
    }

    const study = auth.study;
if (study.status === "COMPLETED") {
      return NextResponse.json(
        {
          error: "A completed study cannot be changed.",
        },
        { status: 400 }
      );
    }

    const updateData: any = {};

    // Handle switching to FREE mode (e.g. when budget is exhausted)
    if (switchToFree || body?.fundingType === "FREE") {
      updateData.fundingType = "FREE";
      updateData.studyType = "FREE";
      updateData.creditPerResponse = 0;
      updateData.creditBudget = 0;
      updateData.rewardCredits = 0;
      updateData.budgetCredits = 0;
      updateData.requiresReapproval = false;
    }

    // Handle updating credit settings on an existing study
    if (newCreditPerResponse !== undefined || newCreditBudget !== undefined) {
      const creditPerResp = newCreditPerResponse !== undefined ? newCreditPerResponse : study.creditPerResponse;
      const creditBudg = newCreditBudget !== undefined ? newCreditBudget : study.creditBudget;

      if (creditPerResp > FEATURES.MAX_CREDITS_PER_RESPONSE) {
        return NextResponse.json(
          { error: `Credit per response exceeds maximum limit of ${FEATURES.MAX_CREDITS_PER_RESPONSE} TC.` },
          { status: 400 }
        );
      }

      if (creditBudg > FEATURES.MAX_CREDIT_BUDGET_PER_STUDY) {
        return NextResponse.json(
          { error: `Credit budget exceeds maximum limit of ${FEATURES.MAX_CREDIT_BUDGET_PER_STUDY} TC.` },
          { status: 400 }
        );
      }

      if (creditBudg < creditPerResp) {
        return NextResponse.json(
          { error: "Credit budget must be greater than or equal to credit per response." },
          { status: 400 }
        );
      }

      updateData.creditPerResponse = creditPerResp;
      updateData.rewardCredits = creditPerResp;
      updateData.creditBudget = creditBudg;
      updateData.budgetCredits = creditBudg;

      // Business Rule: Changing credit settings on an approved/active study triggers re-approval
      if (study.status === "ACTIVE") {
        updateData.requiresReapproval = true;
        updateData.status = "PAUSED";
      }
    }

    const targetStatus = (status as AllowedStatus) || (updateData.status as AllowedStatus) || study.status;

    if (targetStatus === "ACTIVE") {
      if (!user.faydaVerified) {
        return NextResponse.json(
          {
            error:
              "You must complete identity verification with your Ethiopian Fayda National ID before publishing or activating a research study. Please verify in Settings.",
          },
          { status: 403 }
        );
      }

      const collectorBudgetCents = calculateCollectorBudgetCents({
        collectorPayType: updateData.collectorPayType ?? study.collectorPayType,
        collectorPayRateCents: updateData.collectorPayRateCents ?? study.collectorPayRateCents,
        collectorsNeeded: updateData.collectorsNeeded ?? study.collectorsNeeded,
        participantTarget: updateData.participantTarget ?? study.participantTarget,
      });
      if (collectorBudgetCents > 0) {
        const verifiedFunding = await prisma.collectorFundingVerification.findFirst({
          where: {
            studyId: id,
            status: "VERIFIED",
            expectedAmountCents: collectorBudgetCents,
            verifiedAmountCents: collectorBudgetCents,
            settlementMatched: true,
            currency: "ETB",
          },
          select: { id: true },
        });
        if (!verifiedFunding) {
          return NextResponse.json(
            {
              error: "Verify the full ETB collector budget before activating this study.",
              code: "COLLECTOR_BUDGET_VERIFICATION_REQUIRED",
            },
            { status: 400 }
          );
        }
      }

      // Researcher Agreements Gate (Institutional Ethics Approval is optional)
      if (user.role !== "ADMIN") {
        const agreements = checkResearcherPublishAgreements(user);
        if (!agreements.canPublishStudy) {
          return NextResponse.json(
            {
              error: `Accept the ${agreements.missing.join(", ")} before publishing this study.`,
              code: "RESEARCHER_AGREEMENTS_REQUIRED",
              missingPolicies: agreements.missingPolicyKeys,
            },
            { status: 403 }
          );
        }
      }

      // Optional Ethics Approval check (only blocks rejected or expired submissions)
      const ethicsGate = await canPublishStudyWithOptionalEthics(id);
      if (!ethicsGate.canActivate) {
        return NextResponse.json(
          { error: ethicsGate.error, code: "ETHICS_APPROVAL_REQUIRED" },
          { status: 400 }
        );
      }

      // Check if re-approval is required
      if (study.requiresReapproval && !switchToFree && user.role !== "ADMIN") {
        return NextResponse.json(
          {
            error: "This study's credit settings require admin re-approval before it can be activated.",
          },
          { status: 400 }
        );
      }

      updateData.status = "ACTIVE";
    } else if (status) {
      updateData.status = status as AllowedStatus;
    }

    const updatedStudy = await prisma.study.update({
      where: {
        id,
      },
      data: updateData,
    });

    await logActivity({
      userId: user.id,
      action: "STUDY_STATUS_CHANGED",
      description: `Study status updated: ${JSON.stringify(updateData)}`,
      resourceId: updatedStudy.id,
      resourceType: "Study",
    });

    if (updatedStudy.status === "ACTIVE") {
      await recordPublicStudyPublication(updatedStudy.id, user.id);
    }

    return NextResponse.json({
      message: "Study status updated successfully.",
      study: updatedStudy,
    });
  } catch (error) {
    console.error("Study status update error:", error);

    return NextResponse.json(
      {
        error: "Failed to update study status.",
      },
      { status: 500 }
    );
  }
}
