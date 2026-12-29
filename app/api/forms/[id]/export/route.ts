import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activityLog";
import { isTinatFormRecord } from "@/lib/forms/classification";
import {
  buildFormExportBinary,
  FormExportValidationError,
  parseFormExportSelection,
  type FormExportSelection,
} from "@/lib/forms/exportSelection";

async function loadOwnedForm(id: string, userId: string) {
  const form = await prisma.study.findUnique({
    where: { id },
    include: {
      questions: {
        orderBy: { order: "asc" },
      },
      responses: {
        include: {
          answers: true,
        },
        orderBy: { submittedAt: "asc" },
      },
    },
  });

  if (!form || !isTinatFormRecord(form)) {
    return { error: NextResponse.json({ error: "Form not found" }, { status: 404 }) };
  }

  if (form.researcherId !== userId) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { form };
}

async function generateExportResponse(
  form: NonNullable<Awaited<ReturnType<typeof loadOwnedForm>>["form"]>,
  userId: string,
  selection: FormExportSelection
) {
  const payload = buildFormExportBinary({
    formTitle: form.title,
    formDescription: form.description,
    totalFormResponses: form.responses.length,
    questions: form.questions,
    responses: form.responses,
    selection,
  });

  await logActivity({
    userId,
    action: "FORM_DATA_EXPORTED",
    description: `User exported ${payload.selectedRowCount} of ${form.responses.length} responses (${payload.selectedColumnCount} columns) for form "${form.title}" in ${selection.format} format.`,
    resourceId: form.id,
    resourceType: "Study",
    metadata: {
      rowCount: payload.selectedRowCount,
      totalRows: form.responses.length,
      columnCount: payload.selectedColumnCount,
      format: selection.format,
      filtered: Boolean(
        selection.includedResponseIds ||
          selection.includedQuestionIds ||
          selection.answerFilter ||
          selection.searchQuery ||
          selection.dateFrom ||
          selection.dateTo
      ),
    },
  });

  const body =
    typeof payload.body === "string"
      ? payload.body
      : new Uint8Array(payload.body);

  return new NextResponse(body, {
    headers: {
      "Content-Type": payload.contentType,
      "Content-Disposition": `attachment; filename="${payload.filename}"`,
    },
  });
}

export async function GET(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await props.params;
    const owned = await loadOwnedForm(id, session.userId);
    if ("error" in owned) return owned.error;

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    return await generateExportResponse(owned.form, session.userId, {
      format,
      includeSubmissionNumber: true,
      includeRespondentCode: true,
      includeCollectionMethod: true,
      includeSubmittedAt: true,
    });
  } catch (error) {
    console.error("Export form responses error:", error);
    return NextResponse.json({ error: "Failed to export responses" }, { status: 500 });
  }
}

export async function POST(
  req: Request,
  props: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await props.params;
    const owned = await loadOwnedForm(id, session.userId);
    if ("error" in owned) return owned.error;

    const body = await req.json().catch(() => null);
    const selection = parseFormExportSelection(body);

    return await generateExportResponse(owned.form, session.userId, selection);
  } catch (error) {
    if (error instanceof FormExportValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Custom export form responses error:", error);
    return NextResponse.json({ error: "Failed to export selected form data" }, { status: 500 });
  }
}
