import { NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { isPrismaSchemaError } from "@/lib/prismaErrors";

export async function GET(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    const connection = await prisma.orcidConnection.findUnique({
      where: { userId: auth.user.id },
      select: { orcidId: true, connectedAt: true },
    });
    return NextResponse.json({
      connected: Boolean(connection),
      orcidId: connection?.orcidId ?? null,
      connectedAt: connection?.connectedAt ?? null,
    });
  } catch (error) {
    console.error(
      "Could not load ORCID connection status:",
      error instanceof Error ? error.message : "Unknown database error"
    );
    const schemaError = isPrismaSchemaError(error);
    return NextResponse.json(
      {
        error: schemaError
          ? "Integration storage is not ready. Apply pending database migrations."
          : "Could not load ORCID connection status.",
        code: schemaError ? "DATABASE_SCHEMA_NOT_READY" : "INTEGRATION_STATUS_ERROR",
      },
      { status: schemaError ? 503 : 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  await prisma.orcidConnection.deleteMany({ where: { userId: auth.user.id } });
  return NextResponse.json({ connected: false });
}
