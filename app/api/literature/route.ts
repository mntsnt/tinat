import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { authorizeProjectAccess, logProjectActivity } from "@/lib/projects/auth";
import {
  getLiteratureIdentifier,
  getLiteraturePaperLinks,
} from "@/lib/scholarxiv";
import {
  LiteratureSearchUpstreamError,
  normalizeLiteraturePaper,
  parseLiteratureSearchSource,
  searchUnifiedLiterature,
} from "@/lib/literatureSearch";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, role: true },
    });

    if (!user || user.role !== "RESEARCHER") {
      return NextResponse.json(
        { error: "Access denied. Only researchers can access ScholarXIV literature." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const isSaved = searchParams.get("saved") === "true";

    // If requested saved references library
    if (isSaved) {
      const references = await prisma.projectLiteratureReference.findMany({
        where: { addedById: user.id },
        include: {
          project: {
            select: { id: true, title: true, status: true },
          },
        },
        orderBy: { savedAt: "desc" },
      });

      return NextResponse.json({
        references: references.map((ref) => {
          const links = getLiteraturePaperLinks(ref.arxivId);
          return {
            ...ref,
            ...links,
            ...(links.source === "clinicaltrials"
              ? {
                  id: getLiteratureIdentifier(ref.arxivId),
                  url: links.paperUrl,
                  authorsOrSponsor: ref.authors[0] || "Sponsor not listed",
                  year: ref.publishedAt
                    ? new Date(ref.publishedAt).getUTCFullYear()
                    : null,
                }
              : {}),
          };
        }),
      });
    }

    const parsedSource = parseLiteratureSearchSource(searchParams.get("source"));
    if (!parsedSource) {
      return NextResponse.json({ error: "Unsupported literature source." }, { status: 400 });
    }

    const query = searchParams.get("q")?.trim() || "";
    const category = searchParams.get("cat")?.trim() || "";
    const title = searchParams.get("ti")?.trim() || "";
    const condition = searchParams.get("cond")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const location = searchParams.get("locn")?.trim() || "";
    const pageToken = searchParams.get("pageToken")?.trim() || null;
    const rawPubmedPage = searchParams.get("pubmedPage");
    const rawScholarxivPage = searchParams.get("scholarxivPage");
    const pubmedPage = rawPubmedPage !== null ? Number(rawPubmedPage) : null;
    const scholarxivPage = rawScholarxivPage !== null ? Number(rawScholarxivPage) : null;
    const clinicalTrialsExhausted = searchParams.get("ctExhausted") === "true";
    const sortBy = (searchParams.get("sortBy") || "relevance") as "relevance" | "submittedDate";
    const sortOrder = (searchParams.get("sortOrder") || "descending") as "descending" | "ascending";
    const page = Math.max(0, parseInt(searchParams.get("page") || "0", 10) || 0);
    const limit = Math.min(25, Math.max(1, parseInt(searchParams.get("limit") || "10", 10) || 10));

    if (query.length > 300 || condition.length > 300 || location.length > 300) {
      return NextResponse.json(
        { error: "Search queries must be 300 characters or fewer." },
        { status: 400 }
      );
    }

    const rateLimit = checkRateLimit(request, "SCHOLARXIV", `${parsedSource}:${user.id}`);
    if (!rateLimit.allowed) return rateLimit.response;

    try {
      const result = await searchUnifiedLiterature({
        source: parsedSource,
        query,
        category,
        title,
        condition,
        status,
        location,
        sortBy: sortBy === "submittedDate" ? "submittedDate" : "relevance",
        sortOrder: sortOrder === "ascending" ? "ascending" : "descending",
        page,
        limit,
        pageToken,
        pubmedPage: pubmedPage !== null && Number.isFinite(pubmedPage) ? pubmedPage : null,
        scholarxivPage:
          scholarxivPage !== null && Number.isFinite(scholarxivPage) ? scholarxivPage : null,
        clinicalTrialsExhausted,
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
    console.error("GET /api/literature error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to search ScholarXIV papers." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session?.userId) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, role: true },
    });

    if (!user || (user.role !== "RESEARCHER" && user.role !== "ADMIN")) {
      return NextResponse.json(
        { error: "Access denied. Only researchers can save literature references." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }

    const { projectId, paper: rawPaper } = body;
    if (!projectId || typeof projectId !== "string") {
      return NextResponse.json({ error: "A valid target projectId is required." }, { status: 400 });
    }

    const paper = normalizeLiteraturePaper(rawPaper);
    if (!paper) {
      return NextResponse.json({ error: "A valid literature paper is required." }, { status: 400 });
    }

    const { auth, error: authError, status: authStatus } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json({ error: authError || "Project access denied" }, { status: authStatus || 403 });
    }

    const reference = await prisma.projectLiteratureReference.upsert({
      where: {
        projectId_arxivId: { projectId, arxivId: paper.arxivId },
      },
      create: {
        projectId,
        addedById: user.id,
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
      include: {
        project: { select: { id: true, title: true } },
        addedBy: { select: { id: true, name: true } },
      },
    });

    const sourceDisplay =
      paper.source === "clinicaltrials"
        ? "ClinicalTrials.gov"
        : paper.source === "pubmed"
          ? "PubMed"
          : "ScholarXIV";

    await logProjectActivity({
      projectId,
      userId: user.id,
      action: "SAVED_LITERATURE_REFERENCE",
      description: `Saved literature reference "${reference.title}" from ${sourceDisplay}`,
      metadata: { referenceId: reference.id, arxivId: reference.arxivId, source: paper.source },
    });

    return NextResponse.json(
      { reference: { ...reference, ...getLiteraturePaperLinks(reference.arxivId) } },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/literature error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to save literature reference." },
      { status: 500 }
    );
  }
}
