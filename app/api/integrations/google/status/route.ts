import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { GOOGLE_DRIVE_FILE_SCOPE } from "@/lib/googleWorkspace";

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  const connection = await prisma.googleWorkspaceConnection.findUnique({
    where: { userId: auth.user.id },
    select: { scopes: true, updatedAt: true },
  });
  const connected = Boolean(
    connection?.scopes.includes(GOOGLE_DRIVE_FILE_SCOPE)
  );
  return NextResponse.json({
    connected,
    updatedAt: connected ? connection?.updatedAt : null,
  });
}
