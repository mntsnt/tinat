import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeProjectAccess } from "@/lib/projects/auth";
import {
  loadProjectDataset,
  ProjectDatasetExportError,
  toGoogleSheetRows,
} from "@/lib/projects/projectDatasetExport";
import {
  createGoogleApiClient,
  ensureProjectDriveFolder,
  GoogleIntegrationError,
  GOOGLE_DRIVE_API,
  GOOGLE_DRIVE_FILE_SCOPE,
  prepareGoogleSpreadsheet,
  writeGoogleSheetRows,
} from "@/lib/googleWorkspace";

const GOOGLE_FOLDER_MIME_TYPE = "application/vnd.google-apps.folder";
const GOOGLE_SPREADSHEET_MIME_TYPE = "application/vnd.google-apps.spreadsheet";

interface GoogleDriveFile {
  id?: string;
  webViewLink?: string;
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

    const connection = await prisma.googleWorkspaceConnection.findUnique({
      where: { userId: auth.userId },
      select: { scopes: true },
    });
    if (!connection?.scopes.includes(GOOGLE_DRIVE_FILE_SCOPE)) {
      throw new GoogleIntegrationError(
        "Connect Google Drive to export this dataset.",
        "GOOGLE_RECONNECT_REQUIRED",
        401
      );
    }

    const dataset = await loadProjectDataset(projectId);
    const project = dataset.project;

    const savedFolder = await prisma.projectGoogleDriveFolder.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: auth.userId,
          },
        },
        select: { driveFolderId: true },
    });

    const rows = toGoogleSheetRows(dataset);

    const google = createGoogleApiClient(auth.userId);
    const driveFolderId = await ensureProjectDriveFolder(
      savedFolder?.driveFolderId ?? null,
      async () => {
        const response = await google.request(
          `${GOOGLE_DRIVE_API}/files?fields=id`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: `Tinat - ${project.title}`,
              mimeType: GOOGLE_FOLDER_MIME_TYPE,
            }),
          }
        );
        const folder = (await response.json().catch(() => ({}))) as GoogleDriveFile;
        if (!response.ok || !folder.id) {
          throw new GoogleIntegrationError(
            "Google Drive could not create the project folder.",
            "GOOGLE_API_ERROR",
            response.status
          );
        }
        return folder.id;
      },
      async (folderId) => {
        await prisma.projectGoogleDriveFolder.upsert({
          where: {
            projectId_userId: {
              projectId: project.id,
              userId: auth.userId,
            },
          },
          create: {
            projectId: project.id,
            userId: auth.userId,
            driveFolderId: folderId,
          },
          update: { driveFolderId: folderId },
        });
        await prisma.researchProject.updateMany({
          where: { id: project.id, driveFolderId: null },
          data: { driveFolderId: folderId },
        });
      }
    );

    const spreadsheetResponse = await google.request(
      `${GOOGLE_DRIVE_API}/files?fields=id,webViewLink`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${project.title} — Dataset Export`,
          mimeType: GOOGLE_SPREADSHEET_MIME_TYPE,
          parents: [driveFolderId],
        }),
      }
    );
    const spreadsheet = (await spreadsheetResponse.json().catch(() => ({}))) as GoogleDriveFile;
    if (!spreadsheetResponse.ok || !spreadsheet.id) {
      throw new GoogleIntegrationError(
        "Google Drive could not create the dataset spreadsheet.",
        "GOOGLE_API_ERROR",
        spreadsheetResponse.status
      );
    }

    await prepareGoogleSpreadsheet(
      google,
      spreadsheet.id,
      rows.length,
      rows[0].length
    );
    await writeGoogleSheetRows(google, spreadsheet.id, rows);
    return NextResponse.json({
      spreadsheetId: spreadsheet.id,
      spreadsheetUrl:
        spreadsheet.webViewLink ||
        `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheet.id)}/edit`,
      driveFolderId,
    });
  } catch (error) {
    if (error instanceof GoogleIntegrationError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    if (error instanceof ProjectDatasetExportError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("Project dataset export to Google Sheets failed.");
    return NextResponse.json(
      { error: "Could not export the dataset to Google Sheets." },
      { status: 500 }
    );
  }
}
