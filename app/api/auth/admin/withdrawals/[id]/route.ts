import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { logActivity } from "@/lib/activityLog";
import { FEATURES, CREDITS_DISCLAIMER } from "@/lib/config/features";

type Params = {
  params: Promise<{
    id: string;
  }>;
};

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireRole(["ADMIN"], request);
    if (!auth.ok) return auth.response;
    const admin = auth.user;

    if (!FEATURES.WITHDRAWALS_ENABLED) {
      return jsonError(
        `Withdrawal payout processing is currently paused. ${CREDITS_DISCLAIMER}`,
        403,
        "WITHDRAWALS_PAUSED"
      );
    }

    // 3. Get withdrawal ID and requested action
    const { id } = await params;
    const body = await request.json();
    const action = body?.action; // "APPROVE" | "APPROVE_MANUAL" | "REJECT"

    if (action !== "APPROVE" && action !== "APPROVE_MANUAL" && action !== "REJECT") {
      return NextResponse.json(
        { error: "Action must be APPROVE, APPROVE_MANUAL, or REJECT." },
        { status: 400 }
      );
    }

    // 4. Fetch withdrawal record
    const withdrawal = await prisma.withdrawal.findUnique({
      where: { id },
      include: {
        user: {
          include: {
            wallet: true,
          },
        },
      },
    });

    if (!withdrawal) {
      return NextResponse.json(
        { error: "Withdrawal request not found." },
        { status: 404 }
      );
    }

    if (withdrawal.status !== "PENDING" && withdrawal.status !== "PROCESSING") {
      return NextResponse.json(
        { error: "This withdrawal has already been processed." },
        { status: 400 }
      );
    }

    if (action === "REJECT" && withdrawal.status === "PROCESSING") {
      return NextResponse.json(
        { error: "This withdrawal is awaiting payout reconciliation and cannot be refunded or rejected yet." },
        { status: 409 }
      );
    }

    // -----------------------------------------
    // 5. REJECT & REFUND
    // -----------------------------------------
    if (action === "REJECT") {
      const wallet = withdrawal.user.wallet;

      if (!wallet) {
        return NextResponse.json(
          { error: "Participant wallet not found." },
          { status: 400 }
        );
      }

      const [updatedWallet, , updatedWithdrawal] = await prisma.$transaction(async (tx) => {
        const claimed = await tx.withdrawal.updateMany({
          where: { id, status: "PENDING" },
          data: { status: "REJECTED" },
        });
        if (claimed.count !== 1) {
          throw new Error("WITHDRAWAL_ALREADY_PROCESSED");
        }

        const updatedWallet = await tx.wallet.update({
          where: { id: wallet.id },
          data: { balance: { increment: withdrawal.amount } },
        });
        await tx.tinatCreditTransaction.create({
          data: {
            walletId: wallet.id,
            amount: withdrawal.amount,
            type: "REFUND",
            reason: `Withdrawal rejected: ${withdrawal.id}`,
          },
        });
        const updatedWithdrawal = await tx.withdrawal.findUniqueOrThrow({
          where: { id },
        });
        return [updatedWallet, undefined, updatedWithdrawal] as const;
      }).catch((error) => {
        if (error instanceof Error && error.message === "WITHDRAWAL_ALREADY_PROCESSED") {
          throw error;
        }
        throw error;
      });

      await logActivity({
        userId: admin.id,
        action: "WITHDRAWAL_REJECTED",
        description: `Admin rejected withdrawal ${id} of ${withdrawal.amount} TC for ${withdrawal.user.name} and refunded credits`,
        resourceId: id,
        resourceType: "Withdrawal",
      });

      return NextResponse.json({
        message: "Withdrawal rejected and credits refunded to participant.",
        withdrawal: updatedWithdrawal,
        newBalance: updatedWallet.balance,
      });
    }

    // -----------------------------------------
    // 6. APPROVE (AUTOMATIC VIA CHAPA)
    // -----------------------------------------
    if (action === "APPROVE") {
      const secretKey = process.env.CHAPA_SECRET_KEY;

      if (!secretKey) {
        return NextResponse.json(
          {
            error: "CHAPA_SECRET_KEY is not configured on the server. Please configure your Chapa API key in your environment, or choose 'Mark as Manually Paid'.",
            requiresManualOption: true,
          },
          { status: 400 }
        );
      }

      const reserved = await prisma.withdrawal.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "PROCESSING" },
      });
      if (reserved.count !== 1) {
        return NextResponse.json(
          { error: "This withdrawal has already been processed." },
          { status: 400 }
        );
      }

      // Bank code: 855 is Telebirr, 801 is CBE/Awash
      const bankCode = withdrawal.method === "TELEBIRR" ? "855" : "801";
      const transferReference = `pay-${withdrawal.id.slice(-16)}`;

      let chapaRes: Response;
      try {
        chapaRes = await fetch("https://api.chapa.co/v1/transfers", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            account_name: withdrawal.user.name || "Tinat User",
            account_number: withdrawal.accountInfo,
            amount: withdrawal.amount,
            currency: "ETB",
            reference: transferReference,
            bank_code: bankCode,
          }),
        });
      } catch (error) {
        await prisma.withdrawal.updateMany({
          where: { id, status: "PROCESSING" },
          data: { status: "PROCESSING" },
        });
        console.error("[Chapa Transfer Network Error]", error);
        return NextResponse.json(
          { error: "Payment gateway is temporarily unavailable. The withdrawal remains pending.", requiresManualOption: true },
          { status: 502 }
        );
      }

      const chapaData = await chapaRes.json().catch(() => ({}));

      if (!chapaRes.ok || chapaData.status !== "success") {
        await prisma.withdrawal.updateMany({
          where: { id, status: "PROCESSING" },
          data: { status: "PROCESSING" },
        });
        let errorDetail = "Chapa could not process the payout.";
        if (typeof chapaData.message === "string") {
          errorDetail = chapaData.message;
        } else if (typeof chapaData.message === "object" && chapaData.message !== null) {
          errorDetail = Object.values(chapaData.message).flat().join(", ");
        } else if (chapaData.error) {
          errorDetail = typeof chapaData.error === "string" ? chapaData.error : JSON.stringify(chapaData.error);
        }

        console.error("[Chapa Transfer Failed]", { status: chapaRes.status, chapaData });

        return NextResponse.json(
          {
            error: `Payment gateway error: ${errorDetail}`,
            requiresManualOption: true,
          },
          { status: 400 }
        );
      }

      const updatedWithdrawal = await prisma.withdrawal.findUniqueOrThrow({
        where: { id },
      });
      await prisma.withdrawal.updateMany({
        where: { id, status: "PROCESSING" },
        data: { status: "APPROVED" },
      });
      Object.assign(updatedWithdrawal, { status: "APPROVED" });

      await logActivity({
        userId: admin.id,
        action: "WITHDRAWAL_APPROVED_CHAPA",
        description: `Admin approved withdrawal ${id} of ${withdrawal.amount} TC via Chapa Transfer (${withdrawal.method})`,
        resourceId: id,
        resourceType: "Withdrawal",
      });

      return NextResponse.json({
        message: "Withdrawal approved and funds disbursed via Chapa!",
        withdrawal: updatedWithdrawal,
      });
    }

    // -----------------------------------------
    // 7. APPROVE_MANUAL (DIRECT TELEBIRR / BANK OVERRIDE)
    // -----------------------------------------
    if (action === "APPROVE_MANUAL") {
      const claimed = await prisma.withdrawal.updateMany({
        where: { id, status: "PENDING" },
        data: { status: "APPROVED" },
      });
      if (claimed.count !== 1) {
        return NextResponse.json(
          { error: "This withdrawal has already been processed." },
          { status: 400 }
        );
      }
      const updatedWithdrawal = await prisma.withdrawal.findUniqueOrThrow({
        where: { id },
      });

      await logActivity({
        userId: admin.id,
        action: "WITHDRAWAL_APPROVED_MANUAL",
        description: `Admin approved withdrawal ${id} of ${withdrawal.amount} TC as manually paid (${withdrawal.method}: ${withdrawal.accountInfo})`,
        resourceId: id,
        resourceType: "Withdrawal",
      });

      return NextResponse.json({
        message: "Withdrawal marked as approved and manually disbursed.",
        withdrawal: updatedWithdrawal,
      });
    }

    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  } catch (error) {
    console.error("Withdrawal processing error:", error);
    if (error instanceof Error && error.message === "WITHDRAWAL_ALREADY_PROCESSED") {
      return NextResponse.json(
        { error: "This withdrawal has already been processed." },
        { status: 400 }
      );
    }
    return NextResponse.json(
      { error: "Failed to process withdrawal." },
      { status: 500 }
    );
  }
}
