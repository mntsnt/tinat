import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireRole(["ADMIN"], _req);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;

    const study = await prisma.study.findFirst({
      where: { id, ...NON_FORM_STUDY_WHERE },
      include: {
        researcher: {
          select: {
            id: true,
            name: true,
            email: true,
            institution: true,
            fieldOfStudy: true,
            createdAt: true,
          },
        },
        questions: {
          include: {
            options: {
              orderBy: { order: "asc" },
            },
          },
          orderBy: { order: "asc" },
        },
        _count: {
          select: {
            responses: true,
            questions: true,
          },
        },
      },
    });

    if (!study) {
      return NextResponse.json({ error: "Study not found" }, { status: 404 });
    }

    const isFree = study.studyType === "FREE_DATA_COLLECTION" || study.rewardCredits === 0;
    const remainingCredits = study.budgetCredits - study.creditsPaid;
    const participantTargetReached =
      study.participantTarget > 0 && study._count.responses >= study.participantTarget;
    const budgetValid =
      isFree ||
      (study.budgetCredits > 0 &&
        study.rewardCredits > 0 &&
        remainingCredits >= study.rewardCredits &&
        study.questions.length > 0);

    return NextResponse.json({
      study,
      metrics: {
        remainingCredits,
        participantTargetReached,
        budgetValid,
      },
    });
  } catch (error) {
    console.error("Admin study detail fetch error:", error);
    return NextResponse.json({ error: "Failed to fetch study details" }, { status: 500 });
  }
}
