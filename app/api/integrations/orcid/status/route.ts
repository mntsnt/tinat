import { NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  const connection = await prisma.orcidConnection.findUnique({
    where: { userId: auth.user.id },
    select: { orcidId: true, connectedAt: true },
  });
  return NextResponse.json({
    connected: Boolean(connection),
    orcidId: connection?.orcidId ?? null,
    connectedAt: connection?.connectedAt ?? null,
  });
}

export async function DELETE(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  await prisma.orcidConnection.deleteMany({ where: { userId: auth.user.id } });
  return NextResponse.json({ connected: false });
}
