import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureDefaultAskSession, slugifySessionTitle } from "@/lib/askSessions";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await prisma.askProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });

    if (!profile) {
      return NextResponse.json({ sessions: [] });
    }

    const { sessions } = await ensureDefaultAskSession(profile.id);
    const counts = await prisma.askQuestion.groupBy({
      by: ["sessionId", "status"],
      where: { profileId: profile.id, status: { not: "DELETED" } },
      _count: { _all: true },
    });

    const enriched = sessions.map((s) => {
      const rows = counts.filter((c) => c.sessionId === s.id);
      const unanswered = rows.find((r) => r.status === "UNANSWERED")?._count._all ?? 0;
      const answered = rows.find((r) => r.status === "ANSWERED")?._count._all ?? 0;
      const archived = rows.find((r) => r.status === "ARCHIVED")?._count._all ?? 0;
      return {
        ...s,
        counts: {
          unanswered,
          answered,
          archived,
          total: unanswered + answered + archived,
        },
      };
    });

    return NextResponse.json({ sessions: enriched });
  } catch (error) {
    console.error("Error listing ask sessions:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await prisma.askProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!profile) {
      return NextResponse.json({ error: "Create an Ask profile first." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const rawTitle = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const rawDesc = typeof body.description === "string" ? body.description.trim().slice(0, 200) : "";
    const makeDefault = body.makeDefault !== false;

    if (rawTitle.length < 2) {
      return NextResponse.json({ error: "Session title must be at least 2 characters." }, { status: 400 });
    }

    const { sessions } = await ensureDefaultAskSession(profile.id);
    const baseSlug = slugifySessionTitle(rawTitle);
    let slug = baseSlug;
    let suffix = 2;
    const existingSlugs = new Set(sessions.map((s) => s.slug));
    while (existingSlugs.has(slug)) {
      slug = `${baseSlug.slice(0, 34)}-${suffix++}`;
    }

    const created = await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        await tx.askSession.updateMany({
          where: { profileId: profile.id, isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.askSession.create({
        data: {
          profileId: profile.id,
          title: rawTitle,
          slug,
          description: rawDesc || null,
          isActive: true,
          isDefault: makeDefault,
        },
      });
    });

    return NextResponse.json({
      success: true,
      session: {
        ...created,
        counts: { unanswered: 0, answered: 0, archived: 0, total: 0 },
      },
    });
  } catch (error) {
    console.error("Error creating ask session:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await prisma.askProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!profile) {
      return NextResponse.json({ error: "Ask profile not found." }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const { sessionId, title, description, isActive, isDefault } = body as {
      sessionId?: string;
      title?: string;
      description?: string | null;
      isActive?: boolean;
      isDefault?: boolean;
    };

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
    }

    const target = await prisma.askSession.findUnique({ where: { id: sessionId } });
    if (!target || target.profileId !== profile.id) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (isDefault === true) {
        await tx.askSession.updateMany({
          where: { profileId: profile.id, isDefault: true, id: { not: sessionId } },
          data: { isDefault: false },
        });
      }
      const data: Record<string, unknown> = {};
      if (typeof title === "string" && title.trim().length >= 2) {
        data.title = title.trim().slice(0, 80);
      }
      if (description !== undefined) {
        data.description = typeof description === "string" ? description.trim().slice(0, 200) || null : null;
      }
      if (typeof isActive === "boolean") data.isActive = isActive;
      if (isDefault === true) data.isDefault = true;

      return tx.askSession.update({
        where: { id: sessionId },
        data,
      });
    });

    return NextResponse.json({ success: true, session: updated });
  } catch (error) {
    console.error("Error updating ask session:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const profile = await prisma.askProfile.findUnique({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!profile) {
      return NextResponse.json({ error: "Ask profile not found." }, { status: 404 });
    }

    const { searchParams } = new URL(req.url);
    const sessionId = searchParams.get("sessionId");
    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required." }, { status: 400 });
    }

    const sessions = await prisma.askSession.findMany({
      where: { profileId: profile.id },
      orderBy: { createdAt: "desc" },
    });

    if (sessions.length <= 1) {
      return NextResponse.json(
        { error: "You need at least one Ask session." },
        { status: 400 }
      );
    }

    const target = sessions.find((s) => s.id === sessionId);
    if (!target) {
      return NextResponse.json({ error: "Session not found." }, { status: 404 });
    }

    const fallback = sessions.find((s) => s.id !== sessionId)!;

    await prisma.$transaction(async (tx) => {
      await tx.askQuestion.deleteMany({
        where: { profileId: profile.id, sessionId },
      });
      await tx.askSession.delete({ where: { id: sessionId } });
      if (target.isDefault) {
        await tx.askSession.update({
          where: { id: fallback.id },
          data: { isDefault: true },
        });
      }
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting ask session:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
