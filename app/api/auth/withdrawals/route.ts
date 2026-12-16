import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { prisma } from "../../../../lib/prisma";
import { logActivity } from "../../../../lib/activityLog";
import { notifyPlatformAdminByEmail } from "@/lib/platformEmailNotifications";
import { SITE_URL } from "@/lib/siteUrl";
import { FEATURES, CREDITS_DISCLAIMER } from "../../../../lib/config/features";
import { normalizeTelebirrPhone } from "@/lib/payments/telebirr";

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    if (!FEATURES.WITHDRAWALS_ENABLED) {
      return jsonError(
        `Withdrawals are currently disabled. ${CREDITS_DISCLAIMER}`,
        403,
        "WITHDRAWALS_DISABLED"
      );
    }

    // ---------------------------------------------
    // 2. Make sure user is a participant
    // ---------------------------------------------

    if (user.role !== "PARTICIPANT") {
      return NextResponse.json(
        {
          error:
            "Only participants can request withdrawals.",
        },
        { status: 403 }
      );
    }

    if (!user.isVerified) {
      return NextResponse.json(
        {
          error: "Please verify your email address before requesting withdrawals.",
        },
        { status: 403 }
      );
    }

    // ---------------------------------------------
    // 3. Read request body
    // ---------------------------------------------

    const body = await request.json();

    const amount = Number(body?.amount);
    const method = String(
      body?.method || ""
    )
      .trim()
      .toUpperCase();

    const accountInfo = String(
      body?.accountInfo || ""
    ).trim();

    // ---------------------------------------------
    // 4. Validate amount
    // ---------------------------------------------

    if (
      !Number.isInteger(amount) ||
      amount <= 0
    ) {
      return NextResponse.json(
        {
          error:
            "Withdrawal amount must be a positive whole number.",
        },
        { status: 400 }
      );
    }

    // ---------------------------------------------
    // 5. Validate withdrawal method
    // ---------------------------------------------

    if (method !== "TELEBIRR") {
      return NextResponse.json(
        {
          error: "Telebirr is the only supported withdrawal method.",
        },
        { status: 400 }
      );
    }

    // ---------------------------------------------
    // 6. Validate account information
    // ---------------------------------------------

    if (!accountInfo) {
      return NextResponse.json(
        {
          error:
            "Account or phone information is required.",
        },
        { status: 400 }
      );
    }

    if (accountInfo.length > 100) {
      return NextResponse.json(
        {
          error:
            "Account information is too long.",
        },
        { status: 400 }
      );
    }
    const telebirrPhone = normalizeTelebirrPhone(accountInfo);
    if (!telebirrPhone) {
      return NextResponse.json(
        { error: "Enter a valid Ethiopian Telebirr number, such as 09XXXXXXXX, 07XXXXXXXX, or +2519XXXXXXXX." },
        { status: 400 }
      );
    }

    // ---------------------------------------------
    // 7. Perform everything in ONE transaction
    // ---------------------------------------------

    const result = await prisma.$transaction(
      async (tx) => {
        // Get participant wallet
        const wallet =
          await tx.wallet.findUnique({
            where: {
              userId: user.id,
            },
          });

        if (!wallet) {
          throw new Error(
            "WALLET_NOT_FOUND"
          );
        }

        // -----------------------------------------
        // Check balance
        // -----------------------------------------

        if (wallet.balance < amount) {
          throw new Error(
            "INSUFFICIENT_BALANCE"
          );
        }

        // -----------------------------------------
        // Deduct credits
        // -----------------------------------------

        const updatedWallet =
          await tx.wallet.update({
            where: {
              id: wallet.id,
            },
            data: {
              balance: {
                decrement: amount,
              },
            },
          });

        // -----------------------------------------
        // Create withdrawal
        // -----------------------------------------

        const withdrawal =
          await tx.withdrawal.create({
            data: {
              userId: user.id,
              amount,
              method,
              accountInfo: telebirrPhone,
              status: "PENDING",
            },
          });

        // -----------------------------------------
        // Record transaction
        // -----------------------------------------

        await tx.tinatCreditTransaction.create({
          data: {
            walletId: wallet.id,
            amount,
            type: "WITHDRAW",
            reason:
              `Withdrawal request via ${method}`,
          },
        });

        return {
          withdrawal,
          balance: updatedWallet.balance,
        };
      }
    );

    // ---------------------------------------------
    // 8. Success
    // ---------------------------------------------

    await logActivity({
  userId: user.id,
  action: "WITHDRAWAL_REQUESTED",
  description: `Participant requested withdrawal of ${amount} via ${method}`,
  resourceId: result.withdrawal.id,
  resourceType: "Withdrawal",
});
await notifyPlatformAdminByEmail({
  subject: "New participant withdrawal request",
  heading: "Withdrawal request received",
  message: "A participant has submitted a withdrawal request for review.",
  items: [{
    title: `${result.withdrawal.amount} TC via ${result.withdrawal.method}`,
    description: `Requester: ${user.name}`,
    href: `${SITE_URL}/admin/withdrawals`,
    actionLabel: "Review withdrawal requests",
  }],
});
return NextResponse.json(
      {
        message:
          "Withdrawal request submitted successfully.",

        withdrawal: {
          id: result.withdrawal.id,
          amount: result.withdrawal.amount,
          method: result.withdrawal.method,
          status: result.withdrawal.status,
          createdAt:
            result.withdrawal.createdAt,
        },

        newBalance: result.balance,
      },
      { status: 201 }
    );
  } catch (error) {
    // ---------------------------------------------
    // Known errors
    // ---------------------------------------------

    if (
      error instanceof Error &&
      error.message ===
        "WALLET_NOT_FOUND"
    ) {
      return NextResponse.json(
        {
          error:
            "Your wallet could not be found.",
        },
        { status: 400 }
      );
    }

    if (
      error instanceof Error &&
      error.message ===
        "INSUFFICIENT_BALANCE"
    ) {
      return NextResponse.json(
        {
          error:
            "You do not have enough Tinat Credits.",
        },
        { status: 400 }
      );
    }

    // ---------------------------------------------
    // Unexpected error
    // ---------------------------------------------

    console.error(
      "Withdrawal creation error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Failed to create withdrawal request.",
      },
      { status: 500 }
    );
  }
}
