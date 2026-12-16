import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { FEATURES, CREDITS_DISCLAIMER } from "@/lib/config/features";
import { finalizeStudyFundingVerification } from "@/lib/payments/studyFunding";
import { getTelebirrRecipient } from "@/lib/payments/telebirr";
import { submitVerifyEtCheck } from "@/lib/payments/verifyEt";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

function paymentsUnavailable() {
  return NextResponse.json(
    {
      error: `Study funding is currently unavailable. ${CREDITS_DISCLAIMER}`,
      code: "STUDY_FUNDING_UNAVAILABLE",
    },
    { status: 403 }
  );
}

export async function GET(request: Request, { params }: RouteContext) {
  const { id: studyId } = await params;
  const auth = await requireStudyOwnerOrAdmin(studyId, request);
  if (!auth.ok) return auth.response;

  const study = await prisma.study.findUnique({
    where: { id: studyId },
    select: {
      status: true,
      budgetCredits: true,
      creditsPaid: true,
      researcherId: true,
    },
  });
  if (!study) return NextResponse.json({ error: "Study not found." }, { status: 404 });
  if (study.researcherId !== auth.user.id && auth.user.role !== "ADMIN") {
    return NextResponse.json({ error: "You cannot fund this study." }, { status: 403 });
  }

  const recipient = getTelebirrRecipient();
  const paymentEnabled =
    FEATURES.CASH_PAYMENTS_ENABLED &&
    Boolean(process.env.VERIFY_ET_API_KEY) &&
    Boolean(recipient);
  const latestPayment = await prisma.studyPayment.findFirst({
    where: { studyId, paymentProvider: "TELEBIRR" },
    orderBy: { createdAt: "desc" },
    select: {
      paymentReference: true,
      status: true,
      failureReason: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      enabled: paymentEnabled,
      amount: Math.max(0, study.budgetCredits - study.creditsPaid),
      recipient: paymentEnabled ? recipient : null,
      latestPayment,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request, { params }: RouteContext) {
  const { id: studyId } = await params;
  const auth = await requireStudyOwnerOrAdmin(studyId, request);
  if (!auth.ok) return auth.response;

  if (!FEATURES.CASH_PAYMENTS_ENABLED) return paymentsUnavailable();
  if (!process.env.VERIFY_ET_API_KEY || !getTelebirrRecipient()) {
    return NextResponse.json(
      { error: "Telebirr study funding is not fully configured on this server." },
      { status: 503 }
    );
  }

  let body: { reference?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const reference = typeof body.reference === "string" ? body.reference.trim() : "";
  if (!reference || reference.length > 255) {
    return NextResponse.json(
      { error: "Provide a valid Telebirr transaction reference." },
      { status: 400 }
    );
  }

  const study = await prisma.study.findUnique({
    where: { id: studyId },
    select: {
      status: true,
      budgetCredits: true,
      creditsPaid: true,
      researcherId: true,
      researcher: { select: { faydaVerified: true } },
    },
  });
  if (!study) return NextResponse.json({ error: "Study not found." }, { status: 404 });
  if (study.researcherId !== auth.user.id && auth.user.role !== "ADMIN") {
    return NextResponse.json({ error: "You cannot fund this study." }, { status: 403 });
  }
  if (!study.researcher.faydaVerified) {
    return NextResponse.json(
      {
        error: "Verify your Fayda identity before submitting study funding.",
      },
      { status: 403 }
    );
  }
  if (study.status !== "DRAFT") {
    return NextResponse.json({ error: "Only draft studies can be funded." }, { status: 400 });
  }

  const amount = study.budgetCredits - study.creditsPaid;
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "This study has no remaining funding amount." }, { status: 400 });
  }

  let payment = await prisma.studyPayment.findUnique({
    where: { paymentReference: reference },
  });
  if (payment && (
    payment.studyId !== studyId ||
    payment.researcherId !== auth.user.id ||
    payment.paymentProvider !== "TELEBIRR"
  )) {
    return NextResponse.json(
      { error: "This transaction reference has already been submitted." },
      { status: 409 }
    );
  }
  if (payment?.status === "SUCCESS") {
    return NextResponse.json({
      status: payment.status,
      message: "Study funding has already been verified.",
    });
  }
  if (payment?.status === "FAILED") {
    return NextResponse.json(
      {
        status: payment.status,
        error: payment.failureReason || "This transaction could not be verified. Submit a different reference.",
      },
      { status: 400 }
    );
  }
  if (payment?.verifyEtRequestId) {
    return NextResponse.json({
      status: payment.status,
      message: "This payment is already being checked. Refresh the verification status shortly.",
    });
  }

  if (!payment) {
    try {
      payment = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "Study" WHERE "id" = ${studyId} FOR UPDATE;
        `;

        const lockedStudy = await tx.study.findUnique({
          where: { id: studyId },
          select: { status: true, budgetCredits: true, creditsPaid: true },
        });
        if (!lockedStudy || lockedStudy.status !== "DRAFT") {
          throw new Error("STUDY_NOT_FUNDABLE");
        }

        const pending = await tx.studyPayment.findFirst({
          where: {
            studyId,
            paymentProvider: "TELEBIRR",
            status: "PENDING",
          },
          select: { id: true },
        });
        if (pending) throw new Error("STUDY_FUNDING_PENDING");

        const lockedAmount = lockedStudy.budgetCredits - lockedStudy.creditsPaid;
        if (!Number.isFinite(lockedAmount) || lockedAmount <= 0) {
          throw new Error("STUDY_NO_FUNDING_REQUIRED");
        }

        await tx.paymentReferenceClaim.create({
          data: { reference, source: `study-funding:${studyId}` },
        });
        return tx.studyPayment.create({
          data: {
            studyId,
            researcherId: auth.user.id,
            amount: lockedAmount,
            currency: "ETB",
            txRef: `telebirr-${randomUUID()}`,
            paymentProvider: "TELEBIRR",
            paymentReference: reference,
            status: "PENDING",
          },
        });
      });
    } catch (error) {
      if (error instanceof Error && error.message === "STUDY_FUNDING_PENDING") {
        return NextResponse.json(
          { error: "Another Telebirr payment is already being verified for this study." },
          { status: 409 }
        );
      }
      if (error instanceof Error && error.message === "STUDY_NOT_FUNDABLE") {
        return NextResponse.json({ error: "Only draft studies can be funded." }, { status: 400 });
      }
      if (error instanceof Error && error.message === "STUDY_NO_FUNDING_REQUIRED") {
        return NextResponse.json({ error: "This study has no remaining funding amount." }, { status: 400 });
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const existingReference = await prisma.studyPayment.findUnique({
          where: { paymentReference: reference },
        });
        if (existingReference) {
          payment = existingReference;
        } else {
          return NextResponse.json(
            { error: "This transaction reference has already been submitted for another payment." },
            { status: 409 }
          );
        }
      } else {
        console.error("Study Telebirr payment record creation failed:", error);
        return NextResponse.json({ error: "Could not register this Telebirr payment." }, { status: 500 });
      }
    }
  }

  if (!payment) {
    return NextResponse.json({ error: "Could not register this Telebirr payment." }, { status: 500 });
  }
  if (payment.status === "SUCCESS") {
    return NextResponse.json({
      status: payment.status,
      message: "Study funding has already been verified.",
    });
  }
  if (payment.status === "FAILED") {
    return NextResponse.json(
      {
        status: payment.status,
        error: payment.failureReason || "This transaction could not be verified. Submit a different reference.",
      },
      { status: 400 }
    );
  }
  if (payment.verifyEtRequestId) {
    return NextResponse.json({
      status: payment.status,
      message: "This payment is already being checked. Refresh the verification status shortly.",
    });
  }

  let verification;
  try {
    verification = await submitVerifyEtCheck({
      bank: "telebirr",
      reference,
      idempotencyKey: `study-funding-${payment.id}`,
    });
  } catch (error) {
    console.error("Verify.et study-funding request failed:", error);
    return NextResponse.json(
      { error: "Verify.et could not check this payment. Retry with the same reference shortly." },
      { status: 503 }
    );
  }

  if (!verification.requestId) {
    await prisma.studyPayment.update({
      where: { id: payment.id },
      data: {
        status: "FAILED",
        failureReason: "Verify.et did not return a request ID. The payment was not confirmed.",
      },
    });
    return NextResponse.json(
      { error: "Verify.et did not return a request ID. The payment was not confirmed." },
      { status: 502 }
    );
  }

  payment = await prisma.studyPayment.update({
    where: { id: payment.id },
    data: { verifyEtRequestId: verification.requestId },
  });

  const result = verification.data?.[0] ?? verification.verification;
  const isComplete = result?.processingStatus === "completed";
  const isFailed = result?.processingStatus === "failed";
  if (isComplete || isFailed) {
    await finalizeStudyFundingVerification(payment.id, {
      ...result,
      processingStatus: isFailed ? "failed" : "completed",
    });
    payment = await prisma.studyPayment.findUniqueOrThrow({ where: { id: payment.id } });
  }

  return NextResponse.json({
    status: payment.status,
    message: payment.status === "SUCCESS"
      ? "Telebirr study funding verified."
      : payment.status === "FAILED"
        ? payment.failureReason || "This payment could not be verified."
        : "Telebirr payment check queued. The study will be activated after Verify.et confirms the payment.",
  });
}
