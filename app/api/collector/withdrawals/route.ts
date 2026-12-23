import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { checkIsUserCollector } from "@/lib/collector/status";
import { FEATURES } from "@/lib/config/features";
import { parseEtbCents } from "@/lib/payments/collectorCompensation";
import {
  getCollectorEtbSummary,
  normalizeTelebirrNumber,
} from "@/lib/payments/collectorWithdrawals";
import { logActivity } from "@/lib/activityLog";
import { notifyPlatformAdminByEmail } from "@/lib/platformEmailNotifications";
import { SITE_URL } from "@/lib/siteUrl";

export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, role: true, telebirrNumber: true, isVerified: true, faydaVerified: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isCollector =
      user.role === "DATA_COLLECTOR" || (await checkIsUserCollector(user.id));
    if (!isCollector) {
      return NextResponse.json(
        { error: "Become a field data collector first to access ETB payouts." },
        { status: 403 }
      );
    }

    const [summary, requests] = await Promise.all([
      getCollectorEtbSummary(user.id),
      prisma.collectorWithdrawalRequest.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);

    return NextResponse.json({
      telebirrNumber: user.telebirrNumber,
      isVerified: user.isVerified,
      faydaVerified: user.faydaVerified,
      payoutsEnabled: FEATURES.CASH_PAYMENTS_ENABLED,
      summary,
      requests,
    });
  } catch (error) {
    console.error("Failed to load collector withdrawals:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, role: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isCollector =
      user.role === "DATA_COLLECTOR" || (await checkIsUserCollector(user.id));
    if (!isCollector) {
      return NextResponse.json(
        { error: "Only field data collectors can register a Telebirr payout number." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const normalized = normalizeTelebirrNumber(body?.telebirrNumber);
    if (!normalized) {
      return NextResponse.json(
        { error: "Enter a valid Ethiopian Telebirr mobile number (e.g. 09XXXXXXXX or 07XXXXXXXX)." },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { telebirrNumber: normalized },
    });

    await logActivity({
      userId: user.id,
      action: "COLLECTOR_TELEBIRR_UPDATED",
      description: `Field collector registered Telebirr payout number ${normalized}.`,
      resourceId: user.id,
      resourceType: "User",
    });

    return NextResponse.json({ success: true, telebirrNumber: normalized });
  } catch (error) {
    console.error("Failed to update Telebirr number:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;

    if (!FEATURES.CASH_PAYMENTS_ENABLED) {
      return NextResponse.json(
        { error: "ETB payouts are currently disabled on this platform." },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { id: true, role: true, isVerified: true, telebirrNumber: true, name: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const isCollector =
      user.role === "DATA_COLLECTOR" || (await checkIsUserCollector(user.id));
    if (!isCollector) {
      return NextResponse.json(
        { error: "Only field data collectors can request ETB Telebirr withdrawals." },
        { status: 403 }
      );
    }

    if (!user.isVerified) {
      return NextResponse.json(
        { error: "Please verify your email address before requesting a withdrawal." },
        { status: 403 }
      );
    }

    if (!user.telebirrNumber) {
      return NextResponse.json(
        { error: "Register your Telebirr number first before requesting a withdrawal." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const amountCents = parseEtbCents(body?.amountEtb ?? body?.amount);
    if (!amountCents || amountCents < 100) {
      return NextResponse.json(
        { error: "Minimum withdrawal request is 1.00 ETB." },
        { status: 400 }
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "User" WHERE "id" = ${user.id} FOR UPDATE;
      `;

      const summary = await getCollectorEtbSummary(user.id, tx);
      if (amountCents > summary.availableToWithdrawCents) {
        throw new Error("INSUFFICIENT_COLLECTOR_ETB");
      }

      return tx.collectorWithdrawalRequest.create({
        data: {
          userId: user.id,
          amountCents,
          telebirrNumber: user.telebirrNumber!,
          status: "PENDING",
        },
      });
    });

    await logActivity({
      userId: user.id,
      action: "COLLECTOR_WITHDRAWAL_REQUESTED",
      description: `Requested ${(amountCents / 100).toFixed(2)} ETB payout to registered Telebirr ${user.telebirrNumber}.`,
      resourceId: created.id,
      resourceType: "CollectorWithdrawalRequest",
    });

    await notifyPlatformAdminByEmail({
      subject: "New collector payout request",
      heading: "Collector payout request received",
      message: "A field collector has submitted a payout request for review.",
      items: [{
        title: `${(amountCents / 100).toFixed(2)} ETB requested`,
        description: `Requester: ${user.name}`,
        href: `${SITE_URL}/admin/withdrawals`,
        actionLabel: "Review collector payouts",
      }],
    }, "payouts");

    return NextResponse.json({ success: true, request: created }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "INSUFFICIENT_COLLECTOR_ETB") {
      return NextResponse.json(
        { error: "Requested amount exceeds your available unpaid field collector ETB balance." },
        { status: 400 }
      );
    }
    console.error("Failed to create collector withdrawal request:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
