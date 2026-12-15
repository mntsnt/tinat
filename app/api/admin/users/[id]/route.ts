import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { executeBalancedAdminAdjustment } from "@/lib/ledger";
import {
  requireDataDeletionAdmin,
  requireRole,
  verifyAdminDeletePassword,
  verifyAdminReauth,
} from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(["ADMIN"], _req);
    if (!auth.ok) return auth.response;
    const admin = auth.user;

    const { id } = await context.params;

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        institution: true,
        fieldOfStudy: true,
        yearOfStudy: true,
        bio: true,
        avatarUrl: true,
        isVerified: true,
        faydaVerified: true,
        faydaVerifiedAt: true,
        createdAt: true,
        updatedAt: true,
        wallet: {
          select: {
            balance: true,
          },
        },
        studies: {
          take: 10,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            status: true,
            rewardCredits: true,
            createdAt: true,
          },
        },
        withdrawals: {
          take: 10,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            amount: true,
            status: true,
            method: true,
            createdAt: true,
          },
        },
        verifications: {
          orderBy: { submittedAt: "desc" },
          select: {
            id: true,
            verificationType: true,
            status: true,
            submittedAt: true,
            reviewedAt: true,
          },
        },
        _count: {
          select: {
            studies: true,
            participantLinks: true,
            withdrawals: true,
            verifications: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const formattedUser = {
      ...user,
      _count: {
        ...user._count,
        responses: (user._count as any).participantLinks ?? 0,
      },
    };

    return NextResponse.json({ user: formattedUser });
  } catch (error) {
    console.error("Admin user detail fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch user details" }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(["ADMIN"], req);
    if (!auth.ok) return auth.response;
    const admin = auth.user;

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const { isVerified, faydaVerified, role, walletAdjustment, reason } = body;

    const targetUser = await prisma.user.findUnique({
      where: { id },
      include: { wallet: true },
    });

    if (!targetUser) {
      return jsonError("User not found", 404);
    }

    // Require admin re-authentication and mandatory reason when changing a user's role
    if (role && role !== targetUser.role) {
      if (typeof reason !== "string" || !reason.trim()) {
        return jsonError("A formal, non-empty reason is strictly required when modifying a user role.", 400);
      }
      const reauth = await verifyAdminReauth(admin, req, body);
      if (!reauth.ok) return reauth.response;
    }

    const data: any = {};
    if (typeof isVerified === "boolean") {
      data.isVerified = isVerified;
    }

    if (typeof faydaVerified === "boolean") {
      data.faydaVerified = faydaVerified;
      data.faydaVerifiedAt = faydaVerified ? new Date() : null;
    }

    if (role && ["PARTICIPANT", "RESEARCHER", "ADMIN", "DATA_COLLECTOR"].includes(role)) {
      data.role = role;
    }

    const updatedUser = await prisma.$transaction(async (tx) => {
      // Wallet adjustment if specified (balanced double-entry ledger)
      if (typeof walletAdjustment === "number" && walletAdjustment !== 0) {
        await executeBalancedAdminAdjustment({
          userId: id,
          amount: walletAdjustment,
          reason: reason || "Admin discretion",
          adminId: admin.id,
          adminName: admin.name || "Admin",
          tx,
        });

        // Record activity log for wallet credit/debit
        await tx.activityLog.create({
          data: {
            userId: admin.id,
            action: "WALLET_ADJUSTED_BY_ADMIN",
            description: `Admin ${admin.name} adjusted wallet of ${targetUser.name} by ${walletAdjustment > 0 ? "+" : ""}${walletAdjustment} TC. Reason: ${reason || "Admin discretion"}`,
            resourceId: id,
            resourceType: "USER",
          },
        });
      }

      if (Object.keys(data).length > 0) {
        // Record activity log for user changes
        const actionType = (role && role !== targetUser.role) ? "ROLE_CHANGE" : "USER_UPDATED_BY_ADMIN";
        const logDesc = (role && role !== targetUser.role)
          ? `Role changed from ${targetUser.role} to ${role} for user ${targetUser.name} (${targetUser.id}) by Admin ${admin.name}. Reason: ${reason.trim()}`
          : `Admin ${admin.name} updated user ${targetUser.name}: ${JSON.stringify(data)}`;

        await tx.activityLog.create({
          data: {
            userId: admin.id,
            action: actionType,
            description: logDesc,
            resourceId: id,
            resourceType: "USER",
          },
        });

        return tx.user.update({
          where: { id },
          data,
          include: { wallet: true },
        });
      }

      return tx.user.findUnique({
        where: { id },
        include: { wallet: true },
      });
    });

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error) {
    console.error("Admin user update error:", error);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireDataDeletionAdmin(request);
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (id === auth.user.id) {
      return jsonError("You cannot delete the account you are currently using.", 409);
    }

    const body = await request.json().catch(() => ({}));
    const reauth = verifyAdminDeletePassword(request, body);
    if (!reauth.ok) return reauth.response;

    const result = await prisma.$transaction(async (tx) => {
      const target = await tx.user.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!target) return { status: "not_found" as const };

      const ownedStudies = await tx.study.findMany({
        where: { researcherId: id },
        select: { id: true },
      });
      const studyIds = ownedStudies.map((study) => study.id);

      const [
        ledgerEntries,
        creditTransactions,
        consentRecords,
        studyPayments,
        collectorPayouts,
        fundingVerifications,
        ledgerJournals,
        withdrawals,
        collectorWithdrawals,
        wallet,
        ledgerAccount,
      ] = await Promise.all([
        tx.ledgerEntry.count({ where: { account: { userId: id } } }),
        tx.tinatCreditTransaction.count({ where: { wallet: { userId: id } } }),
        tx.consentRecord.count({
          where: { consentForm: { studyId: { in: studyIds } } },
        }),
        tx.studyPayment.count({
          where: {
            OR: [{ researcherId: id }, { studyId: { in: studyIds } }],
          },
        }),
        tx.collectorPayout.count({
          where: {
            OR: [
              { collectorUserId: id },
              { recordedByUserId: id },
              { studyId: { in: studyIds } },
            ],
          },
        }),
        tx.collectorFundingVerification.count({
          where: {
            OR: [{ researcherId: id }, { studyId: { in: studyIds } }],
          },
        }),
        tx.ledgerJournal.count({ where: { studyId: { in: studyIds } } }),
        tx.withdrawal.count({ where: { userId: id } }),
        tx.collectorWithdrawalRequest.count({ where: { userId: id } }),
        tx.wallet.findUnique({
          where: { userId: id },
          select: { balance: true, pendingBalance: true, totalEarned: true, totalWithdrawn: true },
        }),
        tx.ledgerAccount.findUnique({
          where: { userId: id },
          select: { balance: true },
        }),
      ]);

      if (consentRecords > 0) return { status: "retained_consent" as const };
      if (
        ledgerEntries + creditTransactions + studyPayments + collectorPayouts +
          fundingVerifications + ledgerJournals + withdrawals + collectorWithdrawals > 0 ||
        (wallet &&
          (wallet.balance !== 0 ||
            wallet.pendingBalance !== 0 ||
            wallet.totalEarned !== 0 ||
            wallet.totalWithdrawn !== 0)) ||
        (ledgerAccount && ledgerAccount.balance !== 0)
      ) {
        return { status: "financial_history" as const };
      }

      await tx.user.delete({ where: { id } });
      await tx.activityLog.create({
        data: {
          userId: auth.user.id,
          action: "ADMIN_USER_DELETED",
          description: `Admin deleted user account ${target.id}.`,
          resourceId: target.id,
          resourceType: "User",
        },
      });

      return { status: "deleted" as const };
    });

    if (result.status === "not_found") {
      return jsonError("User not found", 404);
    }
    if (result.status === "retained_consent") {
      return jsonError("User cannot be deleted because their studies contain consent records that must be retained.", 409);
    }
    if (result.status === "financial_history") {
      return jsonError("User cannot be deleted because payment, payout, or credit-ledger records must be retained.", 409);
    }

    return NextResponse.json({ success: true, message: "User deleted successfully." });
  } catch (error) {
    console.error("Admin user deletion failed:", error);
    return jsonError("Failed to delete user", 500);
  }
}
