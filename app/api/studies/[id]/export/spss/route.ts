import { NextResponse } from "next/server";
import { requireStudyOwnerOrAdmin } from "@/lib/authGuard";
import { getClientIp } from "@/lib/rateLimit";
import { logActivity } from "@/lib/activityLog";
import {
  loadStudyAnalysisDataset,
  studyExportSlug,
  type StudyOperationalizedScore,
} from "@/lib/export/studyDataset";
import { buildSpssExport, SpssExportError } from "@/lib/export/spss";
import { ResearchDatasetExportError } from "@/lib/projects/projectDatasetExport";

const MAX_SELECTED_RESPONSES = 10_000;
const MAX_OPERATIONALIZED_SCORES = 50;
const MAX_ITEMS_PER_SCORE = 20;

interface SpssExportRequest {
  includedResponseIds: string[];
  operationalizedScores: StudyOperationalizedScore[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSpssExportRequest(value: unknown): SpssExportRequest {
  if (!isRecord(value)) {
    throw new ResearchDatasetExportError("A valid export request is required.", 400);
  }
  const responseIds = value.includedResponseIds;
  if (!Array.isArray(responseIds)) {
    throw new ResearchDatasetExportError(
      `Select between 1 and ${MAX_SELECTED_RESPONSES.toLocaleString()} unique responses to export.`,
      400
    );
  }
  const validResponseIds = responseIds.filter(
    (id): id is string =>
      typeof id === "string" && id.length > 0 && id.length <= 128
  );
  if (
    responseIds.length === 0 ||
    responseIds.length > MAX_SELECTED_RESPONSES ||
    validResponseIds.length !== responseIds.length ||
    new Set(validResponseIds).size !== responseIds.length
  ) {
    throw new ResearchDatasetExportError(
      `Select between 1 and ${MAX_SELECTED_RESPONSES.toLocaleString()} unique responses to export.`,
      responseIds.length > MAX_SELECTED_RESPONSES ? 413 : 400
    );
  }

  const rawScores = value.operationalizedScores ?? [];
  if (
    !Array.isArray(rawScores) ||
    rawScores.length > MAX_OPERATIONALIZED_SCORES
  ) {
    throw new ResearchDatasetExportError(
      `An export can include at most ${MAX_OPERATIONALIZED_SCORES} operationalized variables.`,
      400
    );
  }

  const operationalizedScores: StudyOperationalizedScore[] = rawScores.map(
    (item): StudyOperationalizedScore => {
      if (!isRecord(item)) {
        throw new ResearchDatasetExportError(
          "An operationalized variable has an invalid definition.",
          400
        );
      }
      const { name, sourceQuestionIds, method, reverseQuestionIds } = item;
      if (method !== "sum" && method !== "mean") {
        throw new ResearchDatasetExportError(
          "An operationalized variable has an invalid calculation method.",
          400
        );
      }
      if (
        typeof name !== "string" ||
        name.trim().length === 0 ||
        name.length > 80 ||
        !Array.isArray(sourceQuestionIds) ||
        !Array.isArray(reverseQuestionIds)
      ) {
        throw new ResearchDatasetExportError(
          "An operationalized variable has an invalid name or source question list.",
          400
        );
      }
      const validSourceIds = sourceQuestionIds.filter(
        (id): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 128
      );
      const validReverseIds = reverseQuestionIds.filter(
        (id): id is string =>
          typeof id === "string" && id.length > 0 && id.length <= 128
      );
      if (
        sourceQuestionIds.length < 2 ||
        sourceQuestionIds.length > MAX_ITEMS_PER_SCORE ||
        validSourceIds.length !== sourceQuestionIds.length ||
        new Set(validSourceIds).size !== sourceQuestionIds.length ||
        validReverseIds.length !== reverseQuestionIds.length ||
        new Set(validReverseIds).size !== reverseQuestionIds.length
      ) {
        throw new ResearchDatasetExportError(
          "An operationalized variable has an invalid name, method, or set of source questions.",
          400
        );
      }
      return {
        name: name.trim(),
        sourceQuestionIds: validSourceIds,
        method,
        reverseQuestionIds: validReverseIds,
      };
    }
  );

  return {
    includedResponseIds: validResponseIds,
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
    const dataset = await loadStudyAnalysisDataset(id, exportRequest);
    if (dataset.responseCount === 0) {
      return NextResponse.json(
        { error: "No responses remain in the selected analysis cohort." },
        { status: 400 }
      );
    }

    const savFile = await buildSpssExport(dataset);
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
        timestamp: new Date().toISOString(),
      },
    });

    return new NextResponse(new Uint8Array(savFile), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": `attachment; filename="${studyExportSlug(dataset.title)}-cleaned.sav"`,
        "Content-Type": "application/x-spss-sav",
        "X-Content-Type-Options": "nosniff",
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
