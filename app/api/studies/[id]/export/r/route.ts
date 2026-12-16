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
} from "@/lib/export/studyDataset";
import { ResearchDatasetExportError } from "@/lib/projects/projectDatasetExport";

export async function GET(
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

    const dataset = await loadStudyAnalysisDataset(id);
    const artifacts = await buildRExportArtifacts(dataset);
    await logActivity({
      userId: auth.user.id,
      action: "STUDY_DATA_EXPORTED",
      description: `User ${auth.user.name} exported ${dataset.responseCount} responses for study "${dataset.title}" in R format.`,
      resourceId: id,
      resourceType: "Study",
      metadata: {
        rowCount: dataset.responseCount,
        format: "R",
        ip: getClientIp(request),
        timestamp: new Date().toISOString(),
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
      },
    });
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
