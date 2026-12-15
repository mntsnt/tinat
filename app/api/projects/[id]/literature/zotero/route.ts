import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeProjectAccess, logProjectActivity } from "@/lib/projects/auth";
import {
  ZoteroIntegrationError,
  fetchZoteroItems,
} from "@/lib/zoteroServer";

const MAX_IMPORT_ITEMS = 50;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { auth, error, status } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json(
        { error: error || "Access denied." },
        { status: status || 403 }
      );
    }
    if (!auth.canEditTasks && !auth.canMakeDecisions) {
      return NextResponse.json(
        { error: "You do not have permission to import project references." },
        { status: 403 }
      );
    }

    const body: unknown = await request.json().catch(() => null);
    const rawKeys =
      typeof body === "object" &&
      body !== null &&
      "itemKeys" in body &&
      Array.isArray(body.itemKeys)
        ? body.itemKeys
        : null;
    if (
      !rawKeys ||
      rawKeys.length === 0 ||
      rawKeys.length > MAX_IMPORT_ITEMS ||
      rawKeys.some(
        (key) => typeof key !== "string" || !/^[A-Za-z0-9]{8}$/.test(key)
      )
    ) {
      return NextResponse.json(
        { error: `Select between 1 and ${MAX_IMPORT_ITEMS} valid Zotero references.` },
        { status: 400 }
      );
    }

    const itemKeys = [...new Set((rawKeys as string[]).map((key) => key.toUpperCase()))];
    const { zoteroUserId, items } = await fetchZoteroItems(auth.userId, itemKeys);
    if (items.length === 0) {
      return NextResponse.json(
        { error: "No importable Zotero references matched the selection." },
        { status: 400 }
      );
    }

    const created = await prisma.projectZoteroReference.createMany({
      data: items.map((item) => ({
        projectId,
        importedById: auth.userId,
        zoteroUserId,
        itemKey: item.key,
        itemType: item.itemType,
        title: item.title,
        creators: item.creators,
        publicationDate: item.date,
        publicationTitle: item.publicationTitle,
        doi: item.doi,
        url: item.url,
      })),
      skipDuplicates: true,
    });

    const references = await prisma.projectZoteroReference.findMany({
      where: {
        projectId,
        zoteroUserId,
        itemKey: { in: items.map((item) => item.key) },
      },
      include: { importedBy: { select: { id: true, name: true } } },
      orderBy: { importedAt: "desc" },
    });
    await logProjectActivity({
      projectId,
      userId: auth.userId,
      action: "IMPORTED_ZOTERO_REFERENCES",
      description: `Imported ${created.count} citation${created.count === 1 ? "" : "s"} from Zotero.`,
      metadata: { importedCount: created.count },
    });

    return NextResponse.json(
      { references, importedCount: created.count },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ZoteroIntegrationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    console.error(
      "Project Zotero reference import failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not import Zotero references into this project." },
      { status: 500 }
    );
  }
}
