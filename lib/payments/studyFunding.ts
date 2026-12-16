import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { recordPublicStudyPublication } from "@/lib/platformEmailNotifications";
import { evaluateVerifyEtPayment } from "@/lib/payments/verifyEtPayment";
import type { VerifyEtResult } from "@/lib/payments/verifyEt";

export async function applyStudyFundingVerification(
  tx: Prisma.TransactionClient,
  paymentId: string,
  result: VerifyEtResult
) {
  const payment = await tx.studyPayment.findUnique({
    where: { id: paymentId },
    select: {
      id: true,
      studyId: true,
      researcherId: true,
      amount: true,
      paymentProvider: true,
      status: true,
    },
  });
  if (!payment || payment.paymentProvider !== "TELEBIRR" || payment.status !== "PENDING") {
    return null;
  }

  const amountCents = Math.round(payment.amount * 100);
  const decision = evaluateVerifyEtPayment(
    result,
    amountCents,
    "required study funding amount"
  );
  const updated = await tx.studyPayment.updateMany({
    where: {
      id: payment.id,
      paymentProvider: "TELEBIRR",
      status: "PENDING",
    },
    data: {
      status: decision.status,
      failureReason: decision.failureReason,
    },
  });
  if (updated.count !== 1) return null;

  if (decision.status === "SUCCESS") {
    await tx.study.update({
      where: { id: payment.studyId },
      data: {
        status: "ACTIVE",
        creditsPaid: { increment: Math.round(payment.amount) },
      },
    });
  }

  return {
    status: decision.status,
    studyId: payment.studyId,
    researcherId: payment.researcherId,
    failureReason: decision.failureReason,
  };
}

export async function recordStudyFundingSuccess(outcome: {
  status: "SUCCESS" | "FAILED";
  studyId: string;
  researcherId: string;
  failureReason: string | null;
} | null) {
  if (!outcome || outcome.status !== "SUCCESS") return;

  await logActivity({
    userId: outcome.researcherId,
    action: "PAYMENT_SUCCESS",
    description: `Study ${outcome.studyId} funded through Telebirr.`,
    resourceId: outcome.studyId,
    resourceType: "Study",
  });
  await logActivity({
    userId: outcome.researcherId,
    action: "STUDY_ACTIVATED",
    description: `Study ${outcome.studyId} activated after Telebirr payment verification.`,
    resourceId: outcome.studyId,
    resourceType: "Study",
  });
  await recordPublicStudyPublication(outcome.studyId, outcome.researcherId);
}

export async function finalizeStudyFundingVerification(
  paymentId: string,
  result: VerifyEtResult
) {
  const outcome = await prisma.$transaction((tx) =>
    applyStudyFundingVerification(tx, paymentId, result)
  );
  await recordStudyFundingSuccess(outcome);
  return outcome;
}
