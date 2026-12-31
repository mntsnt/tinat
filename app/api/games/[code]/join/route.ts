import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { jsonError } from "@/lib/validation";
import {
  generatePlayerToken,
  MAX_PLAYERS_PER_ROOM,
  normalizeRoomCode,
  pickPlayerColor,
  sanitizeNickname,
} from "@/lib/games/core";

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

  const { nickname: rawNickname, clientToken: rawToken } = body as {
    nickname?: unknown;
    clientToken?: unknown;
  };

  try {
    const room = await prisma.gameRoom.findUnique({
      where: { code },
      include: { _count: { select: { players: true } } },
    });

    if (!room) return jsonError("Game not found. Check the code and try again.", 404);
    if (room.expiresAt.getTime() < Date.now()) {
      return jsonError("This game room has expired.", 410);
    }

    // Resume existing player session cleanly if they refresh or rejoin
    if (typeof rawToken === "string" && rawToken.trim().length >= 16) {
      const existing = await prisma.gamePlayer.findUnique({
        where: {
          roomId_clientToken: {
            roomId: room.id,
            clientToken: rawToken.trim(),
          },
        },
        select: {
          id: true,
          nickname: true,
          color: true,
          clientToken: true,
        },
      });
      if (existing) {
        return NextResponse.json({
          player: existing,
          clientToken: existing.clientToken,
          resumed: true,
        });
      }
    }

    if (room.status === "FINISHED") {
      return jsonError("This game has already ended.", 409);
    }
    if (room._count.players >= MAX_PLAYERS_PER_ROOM) {
      return jsonError("This game room is full (100 players max).", 409);
    }

    const nickname =
      typeof rawNickname === "string" ? sanitizeNickname(rawNickname) : "";
    if (nickname.length < 2) {
      return jsonError("Enter a nickname of at least 2 characters.", 400);
    }

    const clientToken = generatePlayerToken();
    const player = await prisma.gamePlayer.create({
      data: {
        roomId: room.id,
        nickname,
        clientToken,
        color: pickPlayerColor(room._count.players),
      },
      select: {
        id: true,
        nickname: true,
        color: true,
        clientToken: true,
      },
    });

    return NextResponse.json(
      { player, clientToken: player.clientToken, resumed: false },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/games/[code]/join]", err);
    return jsonError("Could not join the game. Please try again.", 500);
  }
}
