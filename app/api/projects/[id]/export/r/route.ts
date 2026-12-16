import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { authorizeProjectAccess } from "@/lib/projects/auth";
import {
  loadProjectDataset,
  ProjectDatasetExportError,
} from "@/lib/projects/projectDatasetExport";
import {
  buildRExportArtifacts,
  createRExportArchive,
  RExportError,
} from "@/lib/export/r";

function projectFileSlug(slug: string | null, title: string): string {
  const normalized = (slug || title)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "tinat-project";
}

function errorResponse(error: unknown): NextResponse {
  if (
    error instanceof ProjectDatasetExportError ||
    error instanceof RExportError
  ) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  console.error(
    "R dataset export failed:",
    error instanceof Error ? error.message : "Unknown error"
  );
  return NextResponse.json(
    { error: "Could not export the project dataset for R." },
    { status: 500 }
  );
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: projectId } = await params;
    const { auth, error, status } = await authorizeProjectAccess(projectId, request);
    if (!auth) {
      return NextResponse.json({ error }, { status: status || 403 });
    }
    if (!auth.canAccessHealthData) {
      return NextResponse.json(
        { error: "Participant dataset export requires health data clearance." },
        { status: 403 }
      );
    }

    const dataset = await loadProjectDataset(projectId);
    const artifacts = await buildRExportArtifacts(dataset);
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
        "Content-Disposition": `attachment; filename="${projectFileSlug(
          dataset.project.slug,
          dataset.project.title
        )}-r.zip"`,
        "Content-Type": "application/zip",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
