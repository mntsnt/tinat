import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
import { escapeTelegramHtml, getAppBaseUrl, notifyUserByTelegram } from "@/lib/telegram";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const study = await prisma.study.findFirst({
      where: { id, ...NON_FORM_STUDY_WHERE },
      select: {
        id: true,
        status: true,
        isPrivate: true,
        researcherId: true,
        assignedParticipants: { where: { userId: user.id }, select: { id: true } },
        dataCollectors: { where: { userId: user.id }, select: { id: true } },
      },
    });

    if (!study) {
      return NextResponse.json({ error: "Study not found." }, { status: 404 });
    }

    const isPrivileged = study.researcherId === user.id || user.role === "ADMIN";
    const isAssigned = study.assignedParticipants.length > 0 || study.dataCollectors.length > 0;
    if ((study.status !== "ACTIVE" && !isPrivileged) || (study.isPrivate && !isPrivileged && !isAssigned)) {
      return NextResponse.json({ error: "Comments are not available for this study." }, { status: 403 });
    }

    const comments = await prisma.studyComment.findMany({
      where: { studyId: id, parentId: null },
      include: {
        user: { select: { name: true, avatarUrl: true, role: true } },
        replies: {
          include: {
            user: { select: { name: true, avatarUrl: true, role: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ comments });
  } catch (error) {
    console.error("Fetch comments error:", error);
    return NextResponse.json({ error: "Failed to load comments" }, { status: 500 });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    if (!user.isVerified) {
      return NextResponse.json(
        { error: "Please verify your email address before posting comments." },
        { status: 403 }
      );
    }

    const study = await prisma.study.findFirst({
      where: { id, ...NON_FORM_STUDY_WHERE },
      select: { id: true, title: true, status: true, researcherId: true },
    });

    if (!study) {
      return NextResponse.json({ error: "Study not found." }, { status: 404 });
    }

    if (study.status !== "ACTIVE" && study.researcherId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Comments are only allowed on active studies." },
        { status: 403 }
      );
    }

    const { text, parentId } = await request.json();
    if (!text || typeof text !== "string" || text.trim() === "") {
      return NextResponse.json({ error: "Comment text is required." }, { status: 400 });
    }

    if (text.trim().length > 1000) {
      return NextResponse.json({ error: "Comment is too long (maximum 1000 characters)." }, { status: 400 });
    }

    let parentOwnerId: string | null = null;
    if (parentId && typeof parentId === "string") {
      const parentComment = await prisma.studyComment.findUnique({
        where: { id: parentId },
        select: { id: true, studyId: true, userId: true },
      });
      if (!parentComment || parentComment.studyId !== id) {
        return NextResponse.json({ error: "Parent comment not found in this study." }, { status: 404 });
      }
      parentOwnerId = parentComment.userId;
    }

    const comment = await prisma.studyComment.create({
      data: {
        userId: user.id,
        studyId: id,
        parentId: parentId || null,
        text: text.trim(),
      },
      include: {
        user: { select: { id: true, name: true, avatarUrl: true, role: true } }
      }
    });

    // In-app notifications + optional Telegram alerts (fire-and-forget, never block posting)
    const appBaseUrl = getAppBaseUrl();
    const snippet = text.trim().slice(0, 180);
    if (parentOwnerId) {
      if (parentOwnerId !== user.id) {
        await prisma.notification
          .create({
            data: {
              userId: parentOwnerId,
              title: "New reply on your comment",
              message: `${user.name} replied on ${study.title}: “${snippet}”`,
              linkUrl: `/participant/studies/${id}`,
            },
          })
          .catch((notifyErr) => console.error("In-app reply notification error:", notifyErr));

        void notifyUserByTelegram(
          parentOwnerId,
          `<b>New Reply to Your Comment</b>\n${escapeTelegramHtml(user.name)} replied:\n“${escapeTelegramHtml(snippet)}”`,
          { text: "View Study", url: `${appBaseUrl}/participant/studies/${id}` }
        );
      }
    } else if (study.researcherId !== user.id) {
      await prisma.notification
        .create({
          data: {
            userId: study.researcherId,
            title: "New study comment",
            message: `${user.name} commented on ${study.title}: “${snippet}”`,
            linkUrl: `/researcher/studies/${id}?view=discussion`,
          },
        })
        .catch((notifyErr) => console.error("In-app comment notification error:", notifyErr));

      void notifyUserByTelegram(
        study.researcherId,
        `<b>New Study Comment</b>\n${escapeTelegramHtml(user.name)} commented:\n“${escapeTelegramHtml(snippet)}”`,
        { text: "View Discussion", url: `${appBaseUrl}/researcher/studies/${id}?view=discussion` }
      );
    }

    revalidatePath("/researcher");
    return NextResponse.json({ comment });
  } catch (error) {
    console.error("Comment error:", error);
    return NextResponse.json({ error: "Failed to add comment" }, { status: 500 });
  }
}
