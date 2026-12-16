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
    const artifacts = await buildStataArtifacts(dataset);
    await logActivity({
      userId: auth.user.id,
      action: "STUDY_DATA_EXPORTED",
      description: `User ${auth.user.name} exported ${dataset.responseCount} responses for study "${dataset.title}" in Stata format.`,
      resourceId: id,
      resourceType: "Study",
      metadata: {
        rowCount: dataset.responseCount,
        format: "STATA",
        ip: getClientIp(request),
        timestamp: new Date().toISOString(),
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
      },
    });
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
