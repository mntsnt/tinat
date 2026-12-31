import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { jsonError } from "@/lib/validation";
import { computeRaceScore, normalizeRoomCode } from "@/lib/games/core";
import type { GameQuestion } from "@/lib/games/packs";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const rateCheck = checkRateLimit(request, "SUBMISSION");
  if (!rateCheck.allowed) return rateCheck.response;

  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);
  if (!code) return jsonError("Invalid game code.", 400);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const { clientToken, questionIndex, selectedIndex, responseMs } = body as {
    clientToken?: unknown;
    questionIndex?: unknown;
    selectedIndex?: unknown;
    responseMs?: unknown;
  };

  if (typeof clientToken !== "string" || clientToken.trim().length < 16) {
    return jsonError("Missing player session token.", 401);
  }
  if (
    typeof questionIndex !== "number" ||
    !Number.isInteger(questionIndex) ||
    typeof selectedIndex !== "number" ||
    !Number.isInteger(selectedIndex) ||
    selectedIndex < 0 ||
    selectedIndex > 3
  ) {
    return jsonError("Invalid answer payload.", 400);
  }

  try {
    const room = await prisma.gameRoom.findUnique({ where: { code } });
    if (!room) return jsonError("Game not found.", 404);
    if (room.status !== "LIVE") {
      return jsonError(
        room.status === "LOBBY"
          ? "The host hasn't started the game yet."
          : "This game has already ended.",
        409
      );
    }

    const questions = (Array.isArray(room.questionsJson)
      ? room.questionsJson
      : []) as unknown as GameQuestion[];

    const player = await prisma.gamePlayer.findUnique({
      where: {
        roomId_clientToken: {
          roomId: room.id,
          clientToken: clientToken.trim(),
        },
      },
    });
    if (!player) return jsonError("Player session not found in this room.", 404);
    if (player.finishedAt) {
      return jsonError("You have already finished this game.", 409);
    }
    if (questionIndex !== player.currentIndex) {
      return jsonError("Question is out of sync. Refreshing state.", 409);
    }

    const question = questions[questionIndex];
    if (!question) {
      return jsonError("Question not found.", 404);
    }

    const isCorrect = selectedIndex === question.correctIndex;
    const safeResponseMs =
      typeof responseMs === "number" && Number.isFinite(responseMs)
        ? Math.min(Math.max(Math.round(responseMs), 100), 120_000)
        : 5000;
    const { points, penaltyMs } = computeRaceScore({
      isCorrect,
      responseMs: safeResponseMs,
      wrongPenaltyMs: room.wrongPenaltyMs,
    });

    const nextIndex = player.currentIndex + 1;
    const isFinished = nextIndex >= questions.length;
    const now = new Date();

    const updatedPlayer = await prisma.$transaction(async (tx) => {
      await tx.gameAnswer.create({
        data: {
          playerId: player.id,
          questionIndex,
          selectedIndex,
          isCorrect,
          responseMs: safeResponseMs,
        },
      });

      return tx.gamePlayer.update({
        where: { id: player.id },
        data: {
          currentIndex: nextIndex,
          correctCount: { increment: isCorrect ? 1 : 0 },
          wrongCount: { increment: isCorrect ? 0 : 1 },
          score: { increment: points },
          penaltyMs: { increment: penaltyMs },
          finishedAt: isFinished ? now : null,
        },
        select: {
          id: true,
          nickname: true,
          currentIndex: true,
          correctCount: true,
          wrongCount: true,
          score: true,
          penaltyMs: true,
          finishedAt: true,
        },
      });
    });

    return NextResponse.json({
      isCorrect,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      pointsEarned: points,
      penaltyMs,
      isFinished,
      player: updatedPlayer,
    });
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      err.code === "P2002"
    ) {
      return jsonError("Answer already recorded for this question.", 409);
    }
    console.error("[POST /api/games/[code]/answer]", err);
    return jsonError("Could not submit answer.", 500);
  }
}
