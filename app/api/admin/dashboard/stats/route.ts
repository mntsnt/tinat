import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authGuard";
import { getPlatformActivityTimeline } from "@/lib/admin/activity";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { REGISTERED_USER_WHERE } from "@/lib/users/registeredUsers";

export async function GET(req: Request) {
  try {
    const auth = await requireRole(["ADMIN"], req);
    if (!auth.ok) return auth.response;

    const now = new Date();
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const [
      dbHealth,
      totalUsers,
      participantCount,
      researcherCount,
      adminCount,
      totalStudies,
      activeStudies,
      draftStudies,
      completedStudies,
      pausedStudies,
      totalResponses,
      responsesToday,
      pendingVerifications,
      failedPayments,
      recentLogs,
      activityTimeline,
    ] = await Promise.all([
      (async () => {
        const startedAt = process.hrtime.bigint();
        try {
          await prisma.$queryRaw`SELECT 1`;
          return {
            status: "online",
            latencyMs: Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000),
          };
        } catch (error) {
          console.error("Database health check failed:", error);
          return { status: "offline", latencyMs: null };
        }
      })(),
      prisma.user.count({ where: REGISTERED_USER_WHERE }),
      prisma.user.count({ where: { ...REGISTERED_USER_WHERE, role: "PARTICIPANT" } }),
      prisma.user.count({ where: { ...REGISTERED_USER_WHERE, role: "RESEARCHER" } }),
      prisma.user.count({ where: { ...REGISTERED_USER_WHERE, role: "ADMIN" } }),
      prisma.study.count({ where: NON_FORM_STUDY_WHERE }),
      prisma.study.count({ where: { status: "ACTIVE", ...NON_FORM_STUDY_WHERE } }),
      prisma.study.count({ where: { status: "DRAFT", ...NON_FORM_STUDY_WHERE } }),
      prisma.study.count({ where: { status: "COMPLETED", ...NON_FORM_STUDY_WHERE } }),
      prisma.study.count({ where: { status: "PAUSED", ...NON_FORM_STUDY_WHERE } }),
      prisma.response.count({ where: { study: NON_FORM_STUDY_WHERE } }),
      prisma.response.count({ where: { submittedAt: { gte: startOfToday }, study: NON_FORM_STUDY_WHERE } }),
      prisma.verification.count({ where: { status: "PENDING" } }),
      prisma.studyPayment.count({ where: { status: "FAILED" } }),
      prisma.activityLog.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
            },
          },
        },
      }),
      getPlatformActivityTimeline(),
    ]);

    return NextResponse.json({
      database: dbHealth,
      users: {
        total: totalUsers,
        participants: participantCount,
        researchers: researcherCount,
        admins: adminCount,
      },
      studies: {
        total: totalStudies,
        active: activeStudies,
        draft: draftStudies,
        completed: completedStudies,
        paused: pausedStudies,
      },
      responses: {
        total: totalResponses,
        today: responsesToday,
      },
      pending: {
        verifications: pendingVerifications,
        failedPayments: failedPayments,
      },
      recentLogs,
      activity: activityTimeline,
    });
  } catch (error) {
    console.error("Admin dashboard stats error:", error);
    return NextResponse.json({ error: "Failed to fetch dashboard stats" }, { status: 500 });
  }
}
