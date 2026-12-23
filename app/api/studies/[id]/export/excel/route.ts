import { NextResponse } from "next/server";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { jsonError } from "@/lib/validation";
import { getClientIp } from "@/lib/rateLimit";
import { logActivity } from "@/lib/activityLog";
import {
  buildStudyExcelBuffer,
  loadDeidentifiedStudyExport,
  parseStudyExportSelection,
  type StudyExportSelection,
} from "@/lib/export/selection";
import { ResearchDatasetExportError } from "@/lib/projects/projectDatasetExport";

async function handleExcelExport(
  request: Request,
  id: string,
  selection?: StudyExportSelection
) {
  if (!id) {
    return jsonError("Study id is required.", 400);
  }
  const auth = await requireStudyOwnerOrAdmin(id, request);
  if (!auth.ok) return auth.response;

  const { study, deidentified } = await loadDeidentifiedStudyExport(id, selection);
  const buffer = buildStudyExcelBuffer(study, deidentified);
  const exportedAt = new Date().toISOString();

  await logActivity({
    userId: auth.user.id,
    action: "STUDY_DATA_EXPORTED",
    description: `User ${auth.user.name} exported ${study.responses.length} responses (${deidentified.headers.length} columns) for study "${study.title}" in Excel format with Codebook.`,
    resourceId: study.id,
    resourceType: "Study",
    metadata: {
      rowCount: study.responses.length,
      columnCount: deidentified.headers.length,
      format: "EXCEL",
      ip: getClientIp(request),
      timestamp: exportedAt,
    },
  });

  const filename = `${study.title.replace(/[^a-z0-9]/gi, "_").toLowerCase()}_deidentified.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Tinat-Export-Format": "EXCEL",
      "X-Tinat-Exported-At": exportedAt,
      "X-Tinat-Study-Id": study.id,
      "X-Tinat-Export-Rows": String(study.responses.length),
    },
  });
}

export async function GET(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
    return await handleExcelExport(request, id);
  } catch (error) {
    if (error instanceof ResearchDatasetExportError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Excel export error:", error);
    return NextResponse.json({ error: "Failed to export Excel file." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await props.params;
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
    return await handleExcelExport(request, id, selection);
  } catch (error) {
    if (error instanceof ResearchDatasetExportError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error("Custom Excel export error:", error);
    return NextResponse.json({ error: "Failed to export Excel file." }, { status: 500 });
  }
}
