import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { getClientIp } from "@/lib/rateLimit";
import { logActivity } from "@/lib/activityLog";
import {
  buildRExportArtifacts,
  createRExportArchive,
  RExportError,
} from "@/lib/export/r";
import {
  loadStudyAnalysisDataset,
  studyExportSlug,
  type StudyOperationalizedScore,
} from "@/lib/export/studyDataset";
import {
  filterStudyDatasetColumns,
  parseOperationalizedScores,
  parseStudyExportSelection,
  type StudyExportSelection,
} from "@/lib/export/selection";
import { ResearchDatasetExportError } from "@/lib/projects/projectDatasetExport";

async function handleRExport(
  request: Request,
  id: string,
  selection?: StudyExportSelection,
  operationalizedScores?: StudyOperationalizedScore[]
) {
  if (!id) {
    return NextResponse.json({ error: "Study id is required." }, { status: 400 });
  }

  const auth = await requireStudyOwnerOrAdmin(id, request);
  if (!auth.ok) return auth.response;

  const rawDataset = await loadStudyAnalysisDataset(id, {
    includedResponseIds: selection?.includedResponseIds,
    operationalizedScores,
  });
  if (selection?.includedResponseIds && rawDataset.responseCount === 0) {
    return NextResponse.json(
      { error: "No responses remain in the selected rows." },
      { status: 400 }
    );
  }

  const dataset = selection
    ? filterStudyDatasetColumns(rawDataset, selection)
    : rawDataset;
  const artifacts = await buildRExportArtifacts(dataset);

  const exportedAt = new Date().toISOString();
  await logActivity({
    userId: auth.user.id,
    action: "STUDY_DATA_EXPORTED",
    description: `User ${auth.user.name} exported ${dataset.responseCount} responses (${dataset.columns.length} columns) for study "${dataset.title}" in R format.`,
    resourceId: id,
    resourceType: "Study",
    metadata: {
      rowCount: dataset.responseCount,
      columnCount: dataset.columns.length,
      format: "R",
      ip: getClientIp(request),
      timestamp: exportedAt,
    },
  });

  const archive = createRExportArchive(artifacts);
  const archiveStream = Readable.toWeb(archive) as ReadableStream<Uint8Array>;
  void archive.finalize().catch((finalizeError: unknown) => {
    archive.destroy(
      finalizeError instanceof Error
        ? finalizeError
        : new Error("R ZIP export could not be finalized.")
    );
  });

  return new NextResponse(archiveStream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${studyExportSlug(dataset.title)}-r.zip"`,
      "Content-Type": "application/zip",
      "X-Content-Type-Options": "nosniff",
      "X-Tinat-Export-Format": "R",
      "X-Tinat-Exported-At": exportedAt,
      "X-Tinat-Study-Id": id,
      "X-Tinat-Export-Rows": String(dataset.responseCount),
    },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    return await handleRExport(request, id);
  } catch (error) {
    if (
      error instanceof ResearchDatasetExportError ||
      error instanceof RExportError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error(
      "Study R export failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not export the study dataset for R." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Export request must contain valid JSON." },
        { status: 400 }
      );
    }
    const selection = parseStudyExportSelection(body);
    const operationalizedScores = parseOperationalizedScores(body);
    return await handleRExport(request, id, selection, operationalizedScores);
  } catch (error) {
    if (
      error instanceof ResearchDatasetExportError ||
      error instanceof RExportError
    ) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error(
      "Custom Study R export failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not export the study dataset for R." },
      { status: 500 }
    );
  }
}
