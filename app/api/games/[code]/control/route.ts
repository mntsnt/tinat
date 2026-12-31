import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/validation";
import { normalizeRoomCode } from "@/lib/games/core";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const session = await getSession();
  if (!session?.userId) return jsonError("Authentication required.", 401);

  const { code: rawCode } = await context.params;
  const code = normalizeRoomCode(rawCode);
  if (!code) return jsonError("Invalid game code.", 400);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Invalid request body.", 400);
  }

  const { action, playerId } = body as {
    action?: unknown;
    playerId?: unknown;
  };

  try {
    const room = await prisma.gameRoom.findUnique({ where: { code } });
    if (!room) return jsonError("Game not found.", 404);

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { role: true },
    });
    if (room.hostUserId !== session.userId && user?.role !== "ADMIN") {
      return jsonError("Only the game host can control this room.", 403);
    }

    if (action === "start") {
      if (room.status !== "LOBBY") {
        return jsonError("Game has already started.", 409);
      }
      const updated = await prisma.gameRoom.update({
        where: { id: room.id },
        data: { status: "LIVE", startedAt: new Date() },
        select: { code: true, status: true, startedAt: true },
      });
      return NextResponse.json({ room: updated });
    }

    if (action === "finish") {
      const updated = await prisma.gameRoom.update({
        where: { id: room.id },
        data: { status: "FINISHED", finishedAt: new Date() },
        select: { code: true, status: true, finishedAt: true },
      });
      return NextResponse.json({ room: updated });
    }

    if (action === "kick") {
      if (typeof playerId !== "string" || !playerId.trim()) {
        return jsonError("playerId is required to kick a player.", 400);
      }
      await prisma.gamePlayer.deleteMany({
        where: { id: playerId.trim(), roomId: room.id },
      });
      return NextResponse.json({ ok: true });
    }

    return jsonError("Unsupported action. Use 'start', 'finish', or 'kick'.", 400);
  } catch (err) {
    console.error("[POST /api/games/[code]/control]", err);
    return jsonError("Could not update game room.", 500);
  }
}
