import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeProjectAccess, logProjectActivity } from "@/lib/projects/auth";

export async function DELETE(
  request: Request,
  {
    params,
  }: { params: Promise<{ id: string; referenceId: string }> }
) {
  try {
    const { id: projectId, referenceId } = await params;
    const { auth, error, status } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json(
        { error: error || "Access denied." },
        { status: status || 403 }
      );
    }
    if (!auth.canEditTasks && !auth.canMakeDecisions) {
      return NextResponse.json(
        { error: "You do not have permission to remove project references." },
        { status: 403 }
      );
    }

    const reference = await prisma.projectZoteroReference.findFirst({
      where: { id: referenceId, projectId },
      select: { id: true, title: true, itemKey: true },
    });
    if (!reference) {
      return NextResponse.json(
        { error: "Zotero reference not found." },
        { status: 404 }
      );
    }
    await prisma.projectZoteroReference.delete({ where: { id: reference.id } });
    await logProjectActivity({
      projectId,
      userId: auth.userId,
      action: "REMOVED_ZOTERO_REFERENCE",
      description: `Removed Zotero reference "${reference.title}"`,
      metadata: { referenceId: reference.id, itemKey: reference.itemKey },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(
      "Project Zotero reference removal failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not remove the Zotero reference." },
      { status: 500 }
    );
  }
}
