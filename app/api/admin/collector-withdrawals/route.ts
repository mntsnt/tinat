import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { FEATURES } from "@/lib/config/features";
import { getCollectorEtbSummary } from "@/lib/payments/collectorWithdrawals";
import { logActivity } from "@/lib/activityLog";
import { notifyPlatformAdminByEmail } from "@/lib/platformEmailNotifications";
import { SITE_URL } from "@/lib/siteUrl";

export async function GET(request: Request) {
  try {
    const auth = await requireRole(["ADMIN"], request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status");

    const where =
      statusFilter && ["PENDING", "APPROVED", "PAID", "REJECTED"].includes(statusFilter)
        ? { status: statusFilter as "PENDING" | "APPROVED" | "PAID" | "REJECTED" }
        : {};

    const requests = await prisma.collectorWithdrawalRequest.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            telebirrNumber: true,
            faydaVerified: true,
          },
        },
        reviewedBy: {
          select: { id: true, name: true },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    });

    const uniqueUserIds = Array.from(new Set(requests.map((r) => r.userId)));
    const summaries = await Promise.all(
      uniqueUserIds.map(async (uid) => [uid, await getCollectorEtbSummary(uid)] as const)
    );
    const summaryMap = new Map(summaries);

    const enriched = requests.map((r) => ({
      ...r,
      collectorSummary: summaryMap.get(r.userId) || null,
    }));

    return NextResponse.json({ requests: enriched });
  } catch (error) {
    console.error("Failed to fetch admin collector withdrawals:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireRole(["ADMIN"], request);
    if (!auth.ok) return auth.response;

    if (!FEATURES.CASH_PAYMENTS_ENABLED) {
      return NextResponse.json(
        { error: "ETB payouts are disabled on this platform." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const requestId = typeof body?.requestId === "string" ? body.requestId.trim() : "";
    const action = typeof body?.action === "string" ? body.action.trim().toUpperCase() : "";
    const paymentReference =
      typeof body?.paymentReference === "string" ? body.paymentReference.trim() : "";
    const adminNote =
      typeof body?.adminNote === "string" ? body.adminNote.trim().slice(0, 300) : "";

    if (!requestId || (action !== "APPROVE_AND_PAY" && action !== "REJECT")) {
      return NextResponse.json(
        { error: "Provide a valid requestId and action (APPROVE_AND_PAY or REJECT)." },
        { status: 400 }
      );
    }

    if (action === "APPROVE_AND_PAY" && (!paymentReference || paymentReference.length > 200)) {
      return NextResponse.json(
        { error: "Enter the Telebirr transaction reference after transferring the ETB payout." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.collectorWithdrawalRequest.findUnique({
        where: { id: requestId },
        include: {
          user: { select: { id: true, name: true, telebirrNumber: true } },
        },
      });

      if (!reqRow) throw new Error("REQUEST_NOT_FOUND");
      if (reqRow.status !== "PENDING" && reqRow.status !== "APPROVED") {
        throw new Error("ALREADY_PROCESSED");
      }

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "User" WHERE "id" = ${reqRow.userId} FOR UPDATE;
      `;

      const now = new Date();

      if (action === "REJECT") {
        const claimed = await tx.collectorWithdrawalRequest.updateMany({
          where: { id: requestId, status: { in: ["PENDING", "APPROVED"] } },
          data: {
            status: "REJECTED",
            adminNote: adminNote || "Rejected by administrator.",
            reviewedById: auth.user.id,
            reviewedAt: now,
          },
        });
        if (claimed.count !== 1) throw new Error("ALREADY_PROCESSED");

        await tx.notification.create({
          data: {
            userId: reqRow.userId,
            title: "Field Collector Withdrawal Rejected",
            message: `Your withdrawal request of ${(reqRow.amountCents / 100).toFixed(2)} ETB was rejected.${adminNote ? ` Reason: ${adminNote}` : ""}`,
            linkUrl: "/collector/dashboard",
          },
        });

        return tx.collectorWithdrawalRequest.findUniqueOrThrow({ where: { id: requestId } });
      }

      // APPROVE_AND_PAY: allocate FIFO across unpaid studies and write CollectorPayout ledger records
      const summary = await getCollectorEtbSummary(reqRow.userId, tx);
      if (summary.totalUnpaidCents < reqRow.amountCents) {
        throw new Error("EXCEEDS_UNPAID_ACCRUALS");
      }

      let remainingToAllocate = reqRow.amountCents;
      const unpaidStudies = summary.studies.filter((s) => s.remainingDueCents > 0);
      let partIndex = 0;

      for (const s of unpaidStudies) {
        if (remainingToAllocate <= 0) break;
        const payForStudy = Math.min(remainingToAllocate, s.remainingDueCents);
        const ref =
          partIndex === 0 ? paymentReference : `${paymentReference}#${partIndex + 1}`;

        await tx.collectorPayout.create({
          data: {
            studyId: s.studyId,
            collectorUserId: reqRow.userId,
            recordedByUserId: auth.user.id,
            amountCents: payForStudy,
            paymentReference: ref,
          },
        });

        remainingToAllocate -= payForStudy;
        partIndex++;
      }

      const claimed = await tx.collectorWithdrawalRequest.updateMany({
        where: { id: requestId, status: { in: ["PENDING", "APPROVED"] } },
        data: {
          status: "PAID",
          paymentReference,
          adminNote: adminNote || null,
          reviewedById: auth.user.id,
          reviewedAt: now,
          paidAt: now,
        },
      });
      if (claimed.count !== 1) throw new Error("ALREADY_PROCESSED");

      await tx.notification.create({
        data: {
          userId: reqRow.userId,
          title: "Telebirr Payout Sent",
          message: `${(reqRow.amountCents / 100).toFixed(2)} ETB has been paid to your Telebirr number ${reqRow.telebirrNumber}. Ref: ${paymentReference}`,
          linkUrl: "/collector/dashboard",
        },
      });

      return tx.collectorWithdrawalRequest.findUniqueOrThrow({ where: { id: requestId } });
    });

    await logActivity({
      userId: auth.user.id,
      action:
        action === "APPROVE_AND_PAY"
          ? "COLLECTOR_WITHDRAWAL_PAID"
          : "COLLECTOR_WITHDRAWAL_REJECTED",
      description: `${action === "APPROVE_AND_PAY" ? "Paid" : "Rejected"} collector withdrawal request ${requestId} (${(updated.amountCents / 100).toFixed(2)} ETB to ${updated.telebirrNumber}).`,
      resourceId: requestId,
      resourceType: "CollectorWithdrawalRequest",
    });

    await notifyPlatformAdminByEmail({
      subject: "Collector payout status changed",
      heading: action === "APPROVE_AND_PAY" ? "Collector payout completed" : "Collector payout rejected",
      message: action === "APPROVE_AND_PAY"
        ? "A field collector payout request was marked as paid."
        : "A field collector payout request was rejected.",
      items: [{
        title: `${(updated.amountCents / 100).toFixed(2)} ETB`,
        description: `Request status: ${updated.status}`,
        href: `${SITE_URL}/admin/withdrawals`,
        actionLabel: "Open collector payouts",
      }],
    }, "payouts");

    return NextResponse.json({ success: true, request: updated });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "REQUEST_NOT_FOUND") {
        return NextResponse.json({ error: "Withdrawal request not found." }, { status: 404 });
      }
      if (error.message === "ALREADY_PROCESSED") {
        return NextResponse.json({ error: "This request has already been processed." }, { status: 409 });
      }
      if (error.message === "EXCEEDS_UNPAID_ACCRUALS") {
        return NextResponse.json(
          { error: "Request exceeds remaining unpaid collector earnings (part may already have been paid directly)." },
          { status: 409 }
        );
      }
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "This Telebirr transaction reference has already been used." },
        { status: 409 }
      );
    }
    console.error("Failed to process collector withdrawal:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
