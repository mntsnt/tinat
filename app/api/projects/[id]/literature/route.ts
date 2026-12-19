import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeProjectAccess, logProjectActivity } from "@/lib/projects/auth";
import { checkRateLimit } from "@/lib/rateLimit";
import {
  getLiteraturePaperLinks,
} from "@/lib/scholarxiv";
import {
  LiteratureSearchUpstreamError,
  normalizeLiteraturePaper,
  parseLiteratureSearchSource,
  searchUnifiedLiterature,
} from "@/lib/literatureSearch";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { auth, error, status } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json({ error: error || "Access denied" }, { status: status || 403 });
    }

    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q")?.trim() || "";
    const condition = searchParams.get("cond")?.trim() || "";
    const statusFilter = searchParams.get("status")?.trim() || "";
    const location = searchParams.get("locn")?.trim() || "";
    const pageToken = searchParams.get("pageToken")?.trim() || null;

    if (!query && !condition && !statusFilter && !location && !pageToken) {
      const [references, zoteroReferences] = await Promise.all([
        prisma.projectLiteratureReference.findMany({
          where: { projectId },
          include: { addedBy: { select: { id: true, name: true } } },
          orderBy: { savedAt: "desc" },
        }),
        prisma.projectZoteroReference.findMany({
          where: { projectId },
          include: { importedBy: { select: { id: true, name: true } } },
          orderBy: { importedAt: "desc" },
        }),
      ]);
      return NextResponse.json({
        references: references.map((reference) => ({
          ...reference,
          ...getLiteraturePaperLinks(reference.arxivId),
        })),
        zoteroReferences,
      });
    }

    if (query.length > 300 || condition.length > 300 || location.length > 300) {
      return NextResponse.json({ error: "Search queries must be 300 characters or fewer." }, { status: 400 });
    }

    const source = parseLiteratureSearchSource(searchParams.get("source"));
    if (!source) {
      return NextResponse.json({ error: "Unsupported literature source." }, { status: 400 });
    }

    const pageValue = searchParams.get("page") ?? "0";
    const page = Number(pageValue);
    if (!Number.isSafeInteger(page) || page < 0) {
      return NextResponse.json({ error: "Page must be a non-negative integer." }, { status: 400 });
    }

    const rateLimit = checkRateLimit(request, "SCHOLARXIV", `${source}:${auth.userId}`);
    if (!rateLimit.allowed) return rateLimit.response;

    try {
      const result = await searchUnifiedLiterature({
        source,
        query,
        condition,
        status: statusFilter,
        location,
        page,
        limit: 10,
        pageToken,
        scholarxivApiKey: process.env.SCHOLARXIV_API_KEY,
        pubmedApiKey: process.env.PUBMED_API_KEY,
      });
      return NextResponse.json(result);
    } catch (upstreamError) {
      if (upstreamError instanceof LiteratureSearchUpstreamError) {
        return NextResponse.json(
          { error: upstreamError.message },
          { status: upstreamError.status }
        );
      }
      throw upstreamError;
    }
  } catch (error) {
    console.error("GET /api/projects/[id]/literature failed:", error);
    return NextResponse.json({ error: "Failed to load project literature." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { auth, error, status } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json({ error: error || "Access denied" }, { status: status || 403 });
    }
    if (!auth.canEditTasks && !auth.canMakeDecisions) {
      return NextResponse.json({ error: "You do not have permission to save literature references." }, { status: 403 });
    }

    const body: unknown = await request.json().catch(() => null);
    const paper =
      typeof body === "object" && body !== null && "paper" in body
        ? normalizeLiteraturePaper(body.paper)
        : null;
    if (!paper) {
      return NextResponse.json({ error: "A valid literature paper is required." }, { status: 400 });
    }

    const reference = await prisma.projectLiteratureReference.upsert({
      where: {
        projectId_arxivId: { projectId, arxivId: paper.arxivId },
      },
      create: {
        projectId,
        addedById: auth.userId,
        arxivId: paper.arxivId,
        title: paper.title,
        abstract: paper.abstract,
        authors: paper.authors,
        publishedAt: paper.publishedAt ? new Date(paper.publishedAt) : null,
        primaryCategory: paper.primaryCategory,
        categories: paper.categories,
        doi: paper.doi,
      },
      update: {
        title: paper.title,
        abstract: paper.abstract,
        authors: paper.authors,
        publishedAt: paper.publishedAt ? new Date(paper.publishedAt) : null,
        primaryCategory: paper.primaryCategory,
        categories: paper.categories,
        doi: paper.doi,
      },
      include: { addedBy: { select: { id: true, name: true } } },
    });

    await logProjectActivity({
      projectId,
      userId: auth.userId,
      action: "SAVED_LITERATURE_REFERENCE",
      description: `Saved literature reference "${reference.title}"`,
      metadata: { referenceId: reference.id, arxivId: reference.arxivId, source: paper.source },
    });

    return NextResponse.json(
      { reference: { ...reference, ...getLiteraturePaperLinks(reference.arxivId) } },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/projects/[id]/literature failed:", error);
    return NextResponse.json({ error: "Failed to save literature reference." }, { status: 500 });
  }
}
