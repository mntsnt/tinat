import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/validation";
import { normalizeRoomCode, rankPlayers } from "@/lib/games/core";
import type { GameQuestion } from "@/lib/games/packs";
import { SITE_URL } from "@/lib/siteUrl";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);
  if (!code) return jsonError("Invalid game code.", 400);

  try {
    const room = await prisma.gameRoom.findUnique({
      where: { code },
      include: {
        players: {
          orderBy: { joinedAt: "asc" },
          select: {
            id: true,
            nickname: true,
            clientToken: true,
            color: true,
            currentIndex: true,
            correctCount: true,
            wrongCount: true,
            score: true,
            penaltyMs: true,
            finishedAt: true,
            joinedAt: true,
          },
        },
      },
    });

    if (!room) return jsonError("Game not found.", 404);
    if (room.expiresAt.getTime() < Date.now()) {
      return jsonError("This game room has expired.", 410);
    }

    const session = await getSession();
    let isHost = false;
    if (session?.userId) {
      if (session.userId === room.hostUserId) {
        isHost = true;
      } else {
        const user = await prisma.user.findUnique({
          where: { id: session.userId },
          select: { role: true },
        });
        isHost = user?.role === "ADMIN";
      }
    }

    const url = new URL(request.url);
    const token = url.searchParams.get("token")?.trim() || "";
    const questions = (Array.isArray(room.questionsJson)
      ? room.questionsJson
      : []) as unknown as GameQuestion[];

    const ranked = rankPlayers(room.players, room.startedAt);
    const leaderboard = ranked.map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      rank: p.rank,
      currentIndex: p.currentIndex,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      score: p.score,
      penaltyMs: p.penaltyMs,
      finishedAt: p.finishedAt,
      effectiveTimeMs: p.effectiveTimeMs,
    }));

    const meRaw = token
      ? room.players.find((p) => p.clientToken === token) ?? null
      : null;

    let me: Record<string, unknown> | null = null;
    if (meRaw) {
      const myRankEntry = leaderboard.find((p) => p.id === meRaw.id);
      const isPlayerFinished =
        Boolean(meRaw.finishedAt) || room.status === "FINISHED";
      const myAnswers = isPlayerFinished
        ? await prisma.gameAnswer.findMany({
            where: { playerId: meRaw.id },
            orderBy: { questionIndex: "asc" },
            select: {
              questionIndex: true,
              selectedIndex: true,
              isCorrect: true,
              responseMs: true,
            },
          })
        : [];

      me = {
        ...myRankEntry,
        isFinished: Boolean(meRaw.finishedAt),
        currentQuestion:
          room.status === "LIVE" &&
          !meRaw.finishedAt &&
          meRaw.currentIndex < questions.length
            ? {
                index: meRaw.currentIndex,
                prompt: questions[meRaw.currentIndex].prompt,
                options: questions[meRaw.currentIndex].options,
              }
            : null,
        review: isPlayerFinished
          ? questions.map((q, idx) => {
              const ans = myAnswers.find((a) => a.questionIndex === idx);
              return {
                index: idx,
                prompt: q.prompt,
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
                selectedIndex: ans?.selectedIndex ?? null,
                isCorrect: ans?.isCorrect ?? false,
              };
            })
          : undefined,
      };
    }

    const baseUrl = SITE_URL.replace(/\/$/, "");

    return NextResponse.json({
      room: {
        code: room.code,
        title: room.title,
        description: room.description,
        packSlug: room.packSlug,
        status: room.status,
        questionCount: questions.length,
        wrongPenaltyMs: room.wrongPenaltyMs,
        startedAt: room.startedAt,
        finishedAt: room.finishedAt,
        joinUrl: `${baseUrl}/play/${room.code}`,
      },
      isHost,
      leaderboard,
      me,
    });
  } catch (err) {
    console.error("[GET /api/games/[code]]", err);
    return jsonError("Could not load game state.", 500);
  }
}
