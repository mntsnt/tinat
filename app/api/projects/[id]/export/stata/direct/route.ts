import { NextResponse } from "next/server";
import { loadProjectDataset, ProjectDatasetExportError } from "@/lib/projects/projectDatasetExport";
import { buildStataArtifacts, validateStataDirectToken } from "@/lib/export/stata";

export const dynamic = "force-dynamic";

function noStoreJson(message: string, status: number): NextResponse {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    return noStoreJson("Stata direct-load signing is not configured.", 503);
  }

  const { id: projectId } = await params;
  const tokens = new URL(request.url).searchParams.getAll("token");
  if (
    tokens.length !== 1 ||
    !validateStataDirectToken(tokens[0], projectId, secret)
  ) {
    return noStoreJson("Stata export token is invalid or expired.", 401);
  }

  try {
    const dataset = await loadProjectDataset(projectId);
    const { dataset: dta } = await buildStataArtifacts(dataset);
    return new NextResponse(Buffer.from(dta), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": 'attachment; filename="dataset.dta"',
        "Content-Type": "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof ProjectDatasetExportError) {
      return noStoreJson(error.message, error.statusCode);
    }
    console.error(
      "Stata direct dataset download failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return noStoreJson("Could not download the project dataset for Stata.", 500);
  }
}
