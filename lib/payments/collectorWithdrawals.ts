import { prisma } from "@/lib/prisma";
import { Prisma } from "@/generated/prisma/client";

/**
 * Normalizes and validates an Ethiopian mobile number for Telebirr payouts.
 * Accepts 09XXXXXXXX, 07XXXXXXXX, +2519XXXXXXXX, 2519XXXXXXXX, +2517XXXXXXXX, 2517XXXXXXXX.
 * Returns canonical 10-digit format (e.g. "0912345678") or null if invalid.
 */
export function normalizeTelebirrNumber(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/[\s\-().+]/g, "");
  if (/^0[79]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^251[79]\d{8}$/.test(digits)) {
    return `0${digits.slice(3)}`;
  }
  return null;
}

export interface StudyEtbBreakdown {
  studyId: string;
  studyTitle: string;
  collectedCount: number;
  earnedCents: number;
  paidCents: number;
  remainingDueCents: number;
}

export interface CollectorEtbSummary {
  totalEarnedCents: number;
  totalPaidCents: number;
  totalUnpaidCents: number;
  reservedPendingCents: number;
  availableToWithdrawCents: number;
  studies: StudyEtbBreakdown[];
}

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function getCollectorEtbSummary(
  userId: string,
  db: DbClient = prisma
): Promise<CollectorEtbSummary> {
  const [assignments, collectedGrouped, payoutsGrouped, openRequestsAgg] = await Promise.all([
    db.studyDataCollector.findMany({
      where: { userId },
      include: {
        study: {
          select: {
            id: true,
            title: true,
            collectorPayType: true,
            collectorPayRateCents: true,
          },
        },
      },
      orderBy: { assignedAt: "asc" },
    }),
    db.response.groupBy({
      by: ["studyId"],
      where: { collectorId: userId },
      _count: { id: true },
    }),
    db.collectorPayout.groupBy({
      by: ["studyId"],
      where: { collectorUserId: userId },
      _sum: { amountCents: true },
    }),
    db.collectorWithdrawalRequest.aggregate({
      where: {
        userId,
        status: { in: ["PENDING", "APPROVED"] },
      },
      _sum: { amountCents: true },
    }),
  ]);

  const countByStudy = new Map<string, number>();
  for (const row of collectedGrouped) {
    countByStudy.set(row.studyId, row._count.id);
  }

  const paidByStudy = new Map<string, number>();
  for (const row of payoutsGrouped) {
    paidByStudy.set(row.studyId, row._sum.amountCents ?? 0);
  }

  let totalEarnedCents = 0;
  let totalPaidCents = 0;
  let totalUnpaidCents = 0;

  const studies: StudyEtbBreakdown[] = assignments.map((assignment) => {
    const s = assignment.study;
    const collectedCount = countByStudy.get(s.id) || 0;
    const earnedCents =
      s.collectorPayType === "FIXED"
        ? collectedCount > 0
          ? s.collectorPayRateCents
          : 0
        : s.collectorPayType === "PER_RESPONSE"
        ? collectedCount * s.collectorPayRateCents
        : 0;
    const paidCents = paidByStudy.get(s.id) || 0;
    const remainingDueCents = Math.max(0, earnedCents - paidCents);

    totalEarnedCents += earnedCents;
    totalPaidCents += paidCents;
    totalUnpaidCents += remainingDueCents;

    return {
      studyId: s.id,
      studyTitle: s.title,
      collectedCount,
      earnedCents,
      paidCents,
      remainingDueCents,
    };
  });

  const reservedPendingCents = openRequestsAgg._sum.amountCents ?? 0;
  const availableToWithdrawCents = Math.max(0, totalUnpaidCents - reservedPendingCents);

  return {
    totalEarnedCents,
    totalPaidCents,
    totalUnpaidCents,
    reservedPendingCents,
    availableToWithdrawCents,
    studies,
  };
}
