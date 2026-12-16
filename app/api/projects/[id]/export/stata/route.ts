import archiver from "archiver";
import { NextResponse } from "next/server";
import { Readable } from "node:stream";
import { authorizeProjectAccess } from "@/lib/projects/auth";
import {
  loadProjectDataset,
  ProjectDatasetExportError,
} from "@/lib/projects/projectDatasetExport";
import {
  buildStataArtifacts,
  createStataDirectToken,
} from "@/lib/export/stata";
import { SITE_URL } from "@/lib/siteUrl";

type ExportFormat = "zip" | "dta";

interface StataExportOptions {
  format: ExportFormat;
  includeDirectLoadCommand: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readExportOptions(
  request: Request
): Promise<StataExportOptions | NextResponse> {
  const body = await request.text();
  if (!body.trim()) {
    return { format: "zip", includeDirectLoadCommand: false };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isRecord(payload)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const format = payload.format ?? "zip";
  if (format !== "zip" && format !== "dta") {
    return NextResponse.json(
      { error: 'Export format must be "zip" or "dta".' },
      { status: 400 }
    );
  }
  if (
    payload.includeDirectLoadCommand !== undefined &&
    typeof payload.includeDirectLoadCommand !== "boolean"
  ) {
    return NextResponse.json(
      { error: "includeDirectLoadCommand must be a boolean." },
      { status: 400 }
    );
  }
  return {
    format,
    includeDirectLoadCommand: payload.includeDirectLoadCommand === true,
  };
}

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
  if (error instanceof ProjectDatasetExportError) {
    return NextResponse.json({ error: error.message }, { status: error.statusCode });
  }
  console.error(
    "Stata dataset export failed:",
    error instanceof Error ? error.message : "Unknown error"
  );
  return NextResponse.json(
    { error: "Could not export the project dataset for Stata." },
    { status: 500 }
  );
}

function directLoadCommand(projectId: string, token: string): string {
  const url = new URL(
    `/api/projects/${encodeURIComponent(projectId)}/export/stata/direct`,
    SITE_URL
  );
  url.searchParams.set("token", token);
  return `use "${url.toString()}", clear`;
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

    const options = await readExportOptions(request);
    if (options instanceof NextResponse) return options;
    const dataset = await loadProjectDataset(projectId);
    const artifacts = await buildStataArtifacts(dataset);
    const slug = projectFileSlug(dataset.project.slug, dataset.project.title);
    const headers = new Headers({
      "Cache-Control": "no-store",
      "Content-Disposition":
        options.format === "zip"
          ? `attachment; filename="${slug}-stata.zip"`
          : 'attachment; filename="dataset.dta"',
      "Content-Type":
        options.format === "zip"
          ? "application/zip"
          : "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });

    if (options.includeDirectLoadCommand) {
      const secret = process.env.AUTH_SECRET;
      if (!secret) {
        return NextResponse.json(
          { error: "Stata direct-load signing is not configured." },
          { status: 503 }
        );
      }
      const token = createStataDirectToken(projectId, secret);
      headers.set(
        "X-Stata-Direct-Load-Command",
        directLoadCommand(projectId, token)
      );
    }

    if (options.format === "dta") {
      return new NextResponse(Buffer.from(artifacts.dataset), { headers });
    }

    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", (archiveError) => {
      console.error("Stata ZIP export stream failed:", archiveError.message);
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
    return new NextResponse(archiveStream, { headers });
  } catch (error) {
    return errorResponse(error);
  }
}
