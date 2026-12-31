import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { jsonError } from "@/lib/validation";
import { getGamePackBySlug } from "@/lib/games/packs";
import {
  DEFAULT_WRONG_PENALTY_MS,
  GameQuestionsArraySchema,
  generateRoomCode,
  ROOM_TTL_MS,
} from "@/lib/games/core";

export const dynamic = "force-dynamic";

async function requireHostSession() {
  const session = await getSession();
  if (!session?.userId) return { error: jsonError("Authentication required.", 401) };
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, role: true },
  });
  if (!user || (user.role !== "RESEARCHER" && user.role !== "ADMIN")) {
    return { error: jsonError("Researcher access required to host live games.", 403) };
  }
  return { user };
}

export async function GET() {
  const auth = await requireHostSession();
  if ("error" in auth) return auth.error;

  try {
    const rooms = await prisma.gameRoom.findMany({
      where: {
        hostUserId: auth.user.id,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        code: true,
        title: true,
        packSlug: true,
        status: true,
        questionsJson: true,
        createdAt: true,
        startedAt: true,
        finishedAt: true,
        _count: { select: { players: true } },
      },
    });

    return NextResponse.json({
      rooms: rooms.map((r) => ({
        id: r.id,
        code: r.code,
        title: r.title,
        packSlug: r.packSlug,
        status: r.status,
        questionCount: Array.isArray(r.questionsJson) ? r.questionsJson.length : 0,
        playerCount: r._count.players,
        createdAt: r.createdAt,
        startedAt: r.startedAt,
        finishedAt: r.finishedAt,
      })),
    });
  } catch (err) {
    console.error("[GET /api/games]", err);
    return jsonError("Could not load your games.", 500);
  }
}

export async function POST(request: Request) {
  const rateCheck = checkRateLimit(request, "SUBMISSION");
  if (!rateCheck.allowed) return rateCheck.response;

  const auth = await requireHostSession();
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const { packSlug, title, description, questions, wrongPenaltyMs } = body as {
    packSlug?: unknown;
    title?: unknown;
    description?: unknown;
    questions?: unknown;
    wrongPenaltyMs?: unknown;
  };

  let resolvedTitle = "";
  let resolvedSlug = "custom";
  let resolvedDescription: string | null = null;
  let resolvedQuestions: unknown;

  if (typeof packSlug === "string" && packSlug.trim() && packSlug !== "custom") {
    const pack = getGamePackBySlug(packSlug.trim());
    if (!pack) {
      return jsonError("Selected game pack was not found.", 404);
    }
    resolvedTitle = pack.title;
    resolvedSlug = pack.slug;
    resolvedDescription = pack.description;
    resolvedQuestions = pack.questions;
  } else {
    const parsedQuestions = GameQuestionsArraySchema.safeParse(questions);
    if (!parsedQuestions.success) {
      return jsonError("Provide between 3 and 20 valid multiple-choice questions.", 400);
    }
    resolvedQuestions = parsedQuestions.data;
    resolvedTitle =
      typeof title === "string" && title.trim().length >= 3
        ? title.trim().slice(0, 80)
        : "Custom Research Race";
    resolvedDescription =
      typeof description === "string" && description.trim()
        ? description.trim().slice(0, 240)
        : null;
  }

  const penalty =
    typeof wrongPenaltyMs === "number" && Number.isFinite(wrongPenaltyMs)
      ? Math.min(Math.max(Math.round(wrongPenaltyMs), 0), 10_000)
      : DEFAULT_WRONG_PENALTY_MS;

  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = generateRoomCode(6);
      const existing = await prisma.gameRoom.findUnique({
        where: { code },
        select: { id: true },
      });
      if (existing) continue;

      const room = await prisma.gameRoom.create({
        data: {
          code,
          hostUserId: auth.user.id,
          title: resolvedTitle,
          packSlug: resolvedSlug,
          description: resolvedDescription,
          questionsJson: resolvedQuestions as object,
          wrongPenaltyMs: penalty,
          expiresAt: new Date(Date.now() + ROOM_TTL_MS),
        },
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          createdAt: true,
        },
      });

      return NextResponse.json({ room }, { status: 201 });
    }
    return jsonError("Could not allocate a unique game code. Please retry.", 500);
  } catch (err) {
    console.error("[POST /api/games]", err);
    return jsonError("Failed to create game room.", 500);
  }
}
