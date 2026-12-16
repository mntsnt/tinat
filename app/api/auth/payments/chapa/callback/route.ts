import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { getBaseUrl } from "@/lib/getRedirectUri";
import { recordPublicStudyPublication } from "@/lib/platformEmailNotifications";

type ChapaVerifyResponse = {
  status?: string;
  message?: string;
  data?: {
    status?: string;
    amount?: string | number;
    reference?: string;
  };
};

export async function GET(request: Request) {
  const baseUrl = getBaseUrl(request);
  try {
    const { searchParams } = new URL(request.url);

    // Chapa sends trx_ref in the callback URL
    const txRef =
      searchParams.get("trx_ref") ||
      searchParams.get("tx_ref");

    if (!txRef) {
      console.error(
        "Chapa callback: transaction reference missing.",
        Object.fromEntries(searchParams.entries())
      );

      return NextResponse.json(
        {
          error: "Transaction reference is missing.",
        },
        { status: 400 }
      );
    }

    const secretKey = process.env.CHAPA_SECRET_KEY;

    if (!secretKey) {
      console.error("Payment verification is unavailable because processing is not configured.");

      return NextResponse.json(
        {
          error: "Payment processing is currently unavailable.",
        },
        { status: 503 }
      );
    }

    // ---------------------------------------------
    // Find our payment record
    // ---------------------------------------------

    const payment = await prisma.studyPayment.findUnique({
      where: {
        txRef,
        paymentProvider: "CHAPA",
      },
    });

    if (!payment) {
      console.error(
        "Chapa callback: payment not found:",
        txRef
      );

      return NextResponse.json(
        {
          error: "Payment record not found.",
        },
        { status: 404 }
      );
    }

    // ---------------------------------------------
    // Already processed
    // ---------------------------------------------

    if (payment.status === "SUCCESS") {
      return NextResponse.redirect(
        new URL(
          `/researcher/studies/${payment.studyId}?payment=success`,
          baseUrl
        )
      );
    }

    // ---------------------------------------------
    // Verify payment with Chapa
    // ---------------------------------------------

    const chapaResponse = await fetch(
      `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(
        txRef
      )}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    );

    let chapaData: ChapaVerifyResponse = {};

    try {
      chapaData =
        (await chapaResponse.json()) as ChapaVerifyResponse;
    } catch (error) {
      console.error(
        "Chapa verification response was not valid JSON:",
        error
      );

      return NextResponse.redirect(
        new URL(
          `/researcher/studies/${payment.studyId}?payment=failed`,
          baseUrl
        )
      );
    }

    console.log(
      "Chapa verification response:",
      chapaData
    );

    // ---------------------------------------------
    // Check payment status
    // ---------------------------------------------

    const isSuccessful =
      chapaResponse.ok &&
      chapaData.status === "success" &&
      chapaData.data?.status === "success";

    if (!isSuccessful) {
      console.error(
        "Chapa payment verification failed:",
        chapaData
      );

      return NextResponse.redirect(
        new URL(
          `/researcher/studies/${payment.studyId}?payment=failed`,
          baseUrl
        )
      );
    }

    // ---------------------------------------------
    // Verify payment amount
    // ---------------------------------------------

    const paidAmount = Number(
      chapaData.data?.amount
    );

    if (
      !Number.isFinite(paidAmount) ||
      paidAmount !== payment.amount
    ) {
      console.error(
        "Payment amount mismatch:",
        {
          expected: payment.amount,
          received: paidAmount,
          txRef,
        }
      );

      return NextResponse.redirect(
        new URL(
          `/researcher/studies/${payment.studyId}?payment=failed`,
          baseUrl
        )
      );
    }

    // ---------------------------------------------
    // PAYMENT SUCCESS
    // ---------------------------------------------

      const claimed = await prisma.$transaction(async (tx) => {
        const reservation = await tx.studyPayment.updateMany({
          where: {
            txRef,
            status: { in: ["PENDING", "FAILED"] },
          },
          data: {
            status: "SUCCESS",
            chapaRef: chapaData.data?.reference || null,
          },
        });

        if (reservation.count !== 1) {
          return false;
        }

        await tx.study.update({
          where: { id: payment.studyId },
          data: {
            status: "ACTIVE",
            creditsPaid: {
              increment: Math.round(payment.amount),
            },
          },
        });

        return true;
      });

      if (!claimed) {
        return NextResponse.redirect(
          new URL(
            `/researcher/studies/${payment.studyId}?payment=success`,
            baseUrl
          )
        );
      }

      // Log payment success and study activation
      await logActivity({
        userId: payment.researcherId,
        action: "PAYMENT_SUCCESS",
        description: `Study ${payment.studyId} funded successfully.`,
        resourceId: payment.studyId,
        resourceType: "Study",
      });
      await logActivity({
        userId: payment.researcherId,
        action: "STUDY_ACTIVATED",
        description: `Study ${payment.studyId} activated after payment verification`,
        resourceId: payment.studyId,
        resourceType: "Study",
      });

      await recordPublicStudyPublication(payment.studyId, payment.researcherId);

    console.log(
      `Study ${payment.studyId} successfully funded and activated.`
    );

    // ---------------------------------------------
    // Send researcher back to study page
    // ---------------------------------------------

    return NextResponse.redirect(
      new URL(
        `/researcher/studies/${payment.studyId}?payment=success`,
        baseUrl
      )
    );
  } catch (error) {
    console.error(
      "Payment callback error:",
      error
    );

    return NextResponse.json(
      {
        error: "Payment verification failed.",
      },
      { status: 500 }
    );
  }
}