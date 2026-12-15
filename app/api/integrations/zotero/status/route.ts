import { NextResponse } from "next/server";
import { requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { isPrismaSchemaError } from "@/lib/prismaErrors";
import {
  revokeZoteroConnection,
  ZoteroIntegrationError,
} from "@/lib/zoteroServer";

export async function GET(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    const connection = await prisma.zoteroConnection.findUnique({
      where: { userId: auth.user.id },
      select: { zoteroUserId: true, connectedAt: true },
    });
    return NextResponse.json({
      connected: Boolean(connection),
      zoteroUserId: connection?.zoteroUserId ?? null,
      connectedAt: connection?.connectedAt ?? null,
    });
  } catch (error) {
    console.error(
      "Could not load Zotero connection status:",
      error instanceof Error ? error.message : "Unknown database error"
    );
    const schemaError = isPrismaSchemaError(error);
    return NextResponse.json(
      {
        error: schemaError
          ? "Integration storage is not ready. Apply pending database migrations."
          : "Could not load Zotero connection status.",
        code: schemaError ? "DATABASE_SCHEMA_NOT_READY" : "INTEGRATION_STATUS_ERROR",
      },
      { status: schemaError ? 503 : 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const auth = await requireRole("RESEARCHER", request);
  if (!auth.ok) return auth.response;

  try {
    await revokeZoteroConnection(auth.user.id);
    return NextResponse.json({ connected: false });
  } catch (error) {
    if (error instanceof ZoteroIntegrationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error(
      "Zotero connection could not be revoked:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not disconnect Zotero." },
      { status: 502 }
    );
  }
}
