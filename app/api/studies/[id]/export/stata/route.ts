import archiver from "archiver";
import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { getClientIp } from "@/lib/rateLimit";
import { logActivity } from "@/lib/activityLog";
import { buildStataArtifacts } from "@/lib/export/stata";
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

async function handleStataExport(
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
  const artifacts = await buildStataArtifacts(dataset);

  const exportedAt = new Date().toISOString();
  await logActivity({
    userId: auth.user.id,
    action: "STUDY_DATA_EXPORTED",
    description: `User ${auth.user.name} exported ${dataset.responseCount} responses (${dataset.columns.length} columns) for study "${dataset.title}" in Stata format.`,
    resourceId: id,
    resourceType: "Study",
    metadata: {
      rowCount: dataset.responseCount,
      columnCount: dataset.columns.length,
      format: "STATA",
      ip: getClientIp(request),
      timestamp: exportedAt,
    },
  });

  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (error) => {
    console.error("Study Stata ZIP export stream failed:", error.message);
  });
  archive.append(Buffer.from(artifacts.dataset), { name: "dataset.dta" });
  archive.append(artifacts.analysisDo, { name: "analysis.do" });
  archive.append(artifacts.variableMapCsv, { name: "variable_map.csv" });
  const archiveStream = Readable.toWeb(archive) as ReadableStream<Uint8Array>;
  void archive.finalize().catch((finalizeError: unknown) => {
    archive.destroy(
      finalizeError instanceof Error
        ? finalizeError
        : new Error("Stata ZIP export could not be finalized.")
    );
  });

  return new NextResponse(archiveStream, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${studyExportSlug(dataset.title)}-stata.zip"`,
      "Content-Type": "application/zip",
      "X-Content-Type-Options": "nosniff",
      "X-Tinat-Export-Format": "STATA",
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
    return await handleStataExport(request, id);
  } catch (error) {
    if (error instanceof ResearchDatasetExportError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error(
      "Study Stata export failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not export the study dataset for Stata." },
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
    return await handleStataExport(request, id, selection, operationalizedScores);
  } catch (error) {
    if (error instanceof ResearchDatasetExportError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error(
      "Custom Study Stata export failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not export the study dataset for Stata." },
      { status: 500 }
    );
  }
}
