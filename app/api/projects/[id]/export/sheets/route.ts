import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeProjectAccess } from "@/lib/projects/auth";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";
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
const MAX_EXPORT_RESPONSES = 10_000;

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

    const project = await prisma.researchProject.findUnique({
      where: { id: projectId },
      select: { id: true, title: true, driveFolderId: true },
    });
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    const linkedStudies = await prisma.projectLinkedStudy.findMany({
      where: { projectId, study: NON_FORM_STUDY_WHERE },
      select: {
        study: {
          select: {
            id: true,
            title: true,
            questions: {
              select: { id: true, text: true, order: true },
              orderBy: { order: "asc" },
            },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });
    if (linkedStudies.length === 0) {
      return NextResponse.json(
        { error: "Link at least one data-collection study before exporting." },
        { status: 400 }
      );
    }

    const savedFolder = await prisma.projectGoogleDriveFolder.findUnique({
        where: {
          projectId_userId: {
            projectId,
            userId: auth.userId,
          },
        },
        select: { driveFolderId: true },
    });

    const studies = linkedStudies.map(({ study }) => study);
    const questionColumns = studies.flatMap((study) =>
      study.questions.map((question) => ({
        ...question,
        studyId: study.id,
        studyTitle: study.title,
      }))
    );
    const rows: string[][] = [[
      "Study",
      "Submission #",
      "Submitted At",
      ...questionColumns.map(
        (question) =>
          `${question.studyTitle} - Q${question.order + 1}: ${question.text}`
      ),
    ]];

    let responseCount = 0;
    for (const study of studies) {
      const remaining = MAX_EXPORT_RESPONSES - responseCount;
      const responses = await prisma.response.findMany({
        where: { studyId: study.id },
        orderBy: { submittedAt: "asc" },
        take: remaining + 1,
        select: {
          submittedAt: true,
          answers: {
            select: { questionId: true, textValue: true, numberValue: true },
          },
        },
      });
      if (responses.length > remaining) {
        return NextResponse.json(
          { error: `This export is limited to ${MAX_EXPORT_RESPONSES.toLocaleString()} responses.` },
          { status: 413 }
        );
      }

      for (const [index, response] of responses.entries()) {
        const answerByQuestionId = new Map(
          response.answers.map((answer) => [
            answer.questionId,
            answer.textValue ?? (
              answer.numberValue === null ? "" : String(answer.numberValue)
            ),
          ])
        );
        rows.push([
          study.title,
          String(index + 1),
          response.submittedAt.toISOString(),
          ...questionColumns.map((question) =>
            question.studyId === study.id
              ? answerByQuestionId.get(question.id) || ""
              : ""
          ),
        ]);
      }
      responseCount += responses.length;
    }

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
    console.error("Project dataset export to Google Sheets failed.");
    return NextResponse.json(
      { error: "Could not export the dataset to Google Sheets." },
      { status: 500 }
    );
  }
}
