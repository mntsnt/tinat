import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;

  let body: { reviewStatus?: unknown; reviewNotes?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
  }

  const reviewStatus = typeof body.reviewStatus === "string" ? body.reviewStatus : "";
  if (!["PENDING", "APPROVED", "FLAGGED", "REJECTED"].includes(reviewStatus)) {
    return NextResponse.json({ error: "Invalid reviewStatus." }, { status: 400 });
  }

  const response = await prisma.response.findUnique({
    where: { id },
    select: { id: true, study: { select: { researcherId: true } } },
  });
  if (!response) return NextResponse.json({ error: "Submission not found." }, { status: 404 });

  const canReview =
    response.study.researcherId === auth.user.id ||
    auth.user.role === "ADMIN" ||
    auth.user.role === "FIELD_SUPERVISOR";
  if (!canReview) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const updated = await prisma.response.update({
    where: { id },
    data: {
      reviewStatus: reviewStatus as "PENDING" | "APPROVED" | "FLAGGED" | "REJECTED",
      reviewNotes: typeof body.reviewNotes === "string" ? body.reviewNotes.slice(0, 5000) : null,
    },
  });
  return NextResponse.json({ success: true, submission: updated });
}
