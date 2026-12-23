import { NextResponse } from "next/server";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { getClientIp } from "@/lib/rateLimit";
import { logActivity } from "@/lib/activityLog";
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
import { buildSpssExport, SpssExportError } from "@/lib/export/spss";
import { ResearchDatasetExportError } from "@/lib/projects/projectDatasetExport";

interface SpssExportRequest extends StudyExportSelection {
  includedResponseIds: string[];
  operationalizedScores: StudyOperationalizedScore[];
}

function parseSpssExportRequest(value: unknown): SpssExportRequest {
  const selection = parseStudyExportSelection(value, { requireResponseIds: true });
  const operationalizedScores = parseOperationalizedScores(value);

  return {
    ...selection,
    includedResponseIds: selection.includedResponseIds || [],
    operationalizedScores,
  };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Study id is required." }, { status: 400 });
    }
    const auth = await requireStudyOwnerOrAdmin(id, request);
    if (!auth.ok) return auth.response;

    let rawRequest: unknown;
    try {
      rawRequest = await request.json();
    } catch {
      return NextResponse.json(
        { error: "The SPSS export request must contain valid JSON." },
        { status: 400 }
      );
    }
    const exportRequest = parseSpssExportRequest(rawRequest);
    const rawDataset = await loadStudyAnalysisDataset(id, exportRequest);
    if (rawDataset.responseCount === 0) {
      return NextResponse.json(
        { error: "No responses remain in the selected analysis cohort." },
        { status: 400 }
      );
    }
    const dataset = filterStudyDatasetColumns(rawDataset, exportRequest);

    const savFile = await buildSpssExport(dataset);
    const exportedAt = new Date().toISOString();
    await logActivity({
      userId: auth.user.id,
      action: "STUDY_DATA_EXPORTED",
      description: `User ${auth.user.name} exported ${dataset.responseCount} responses for study "${dataset.title}" in SPSS format.`,
      resourceId: id,
      resourceType: "Study",
      metadata: {
        rowCount: dataset.responseCount,
        format: "SPSS",
        operationalizedVariableCount: exportRequest.operationalizedScores.length,
        ip: getClientIp(request),
        timestamp: exportedAt,
      },
    });

    return new NextResponse(new Uint8Array(savFile), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": `attachment; filename="${studyExportSlug(dataset.title)}-cleaned.sav"`,
        "Content-Type": "application/x-spss-sav",
        "X-Content-Type-Options": "nosniff",
        "X-Tinat-Export-Format": "SPSS",
        "X-Tinat-Exported-At": exportedAt,
        "X-Tinat-Study-Id": id,
        "X-Tinat-Export-Rows": String(dataset.responseCount),
      },
    });
  } catch (error) {
    if (
      error instanceof ResearchDatasetExportError ||
      error instanceof SpssExportError
    ) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error(
      "Study SPSS export failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return NextResponse.json(
      { error: "Could not export the study dataset for SPSS." },
      { status: 500 }
    );
  }
}
