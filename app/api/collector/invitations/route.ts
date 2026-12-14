import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const invitations = await prisma.collectorInvitation.findMany({
      where: {
        inviteeId: user.id,
        status: "PENDING",
        study: NON_FORM_STUDY_WHERE,
      },
      include: {
        study: { select: { id: true, title: true } },
        inviter: { select: { name: true } }
      }
    });

    return NextResponse.json({ invitations });
  } catch (error) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { invitationId, status } = await req.json();

    if (!["ACCEPTED", "DECLINED"].includes(status)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }

    const invitation = await prisma.collectorInvitation.findFirst({
      where: {
        id: invitationId,
        inviteeId: user.id,
        study: NON_FORM_STUDY_WHERE,
      }
    });

    if (!invitation || invitation.status !== "PENDING") {
      return NextResponse.json({ error: "Invitation not found or not pending" }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.collectorInvitation.update({
        where: { id: invitationId },
        data: { status }
      });

      if (status === "ACCEPTED") {
        await tx.studyDataCollector.create({
          data: {
            studyId: invitation.studyId,
            userId: user.id
          }
        });
      }

      await tx.notification.create({
        data: {
          userId: invitation.inviterId,
          title: "Collector Invitation " + (status === "ACCEPTED" ? "Accepted" : "Declined"),
          message: `${user.name} has ${status.toLowerCase()} your invitation to collect data for study ID: ${invitation.studyId}`,
          linkUrl: `/researcher/studies/${invitation.studyId}`
        }
      });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
