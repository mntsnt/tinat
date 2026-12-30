import archiver from "archiver";
import { prisma } from "./prisma";
import { logActivity } from "./activityLog";
import { isTinatFormRecord, NON_FORM_STUDY_WHERE } from "./forms/classification";
import { buildFormExportBinary } from "./forms/exportSelection";
import {
  buildStudyCsvContent,
  buildStudyExcelBuffer,
  loadDeidentifiedStudyExport,
} from "./export/selection";
import { loadStudyAnalysisDataset, studyExportSlug } from "./export/studyDataset";
import { buildSpssExport } from "./export/spss";
import { buildRExportArtifacts, createRExportArchive } from "./export/r";
import { buildStataArtifacts } from "./export/stata";
import {
  escapeTelegramHtml,
  sendTelegramDocument,
  sendTelegramMessage,
} from "./telegram";
import type { BotUserContext } from "./telegramBotViews";

export type StudyExportFormat = "csv" | "xlsx" | "spss" | "r" | "stata";
export type FormExportFormat = "csv" | "xlsx";

const TELEGRAM_MAX_FILE_BYTES = 45 * 1024 * 1024; // Stay safely under Telegram's 50 MB Bot API limit

function collectStreamBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer | Uint8Array | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

function sendTooLargeMessage(chatId: string, label: string, backCallback: string) {
  return sendTelegramMessage(
    chatId,
    `${escapeTelegramHtml(label)} exceeds Telegram's file size limit. Please download it directly inside Tinat.`,
    {
      keyboard: [
        [
          { text: "Back", callbackData: backCallback },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    }
  );
}

export async function sendFormExportToTelegram(
  chatId: string,
  user: BotUserContext,
  formId: string,
  format: FormExportFormat
): Promise<void> {
  const form = await prisma.study.findUnique({
    where: { id: formId },
    include: {
      questions: { orderBy: { order: "asc" } },
      responses: {
        include: { answers: true },
        orderBy: { submittedAt: "asc" },
      },
    },
  });

  if (!form || !isTinatFormRecord(form)) {
    await sendTelegramMessage(chatId, "Form not found.", {
      keyboard: [[{ text: "My Forms", callbackData: "my_forms" }, { text: "Menu", callbackData: "menu" }]],
    });
    return;
  }

  if (form.researcherId !== user.id && user.role !== "ADMIN") {
    await sendTelegramMessage(chatId, "Only the form owner can export its responses.", {
      keyboard: [[{ text: "My Forms", callbackData: "my_forms" }, { text: "Menu", callbackData: "menu" }]],
    });
    return;
  }

  try {
    const payload = buildFormExportBinary({
      formTitle: form.title,
      formDescription: form.description,
      totalFormResponses: form.responses.length,
      questions: form.questions,
      responses: form.responses,
      selection: {
        format,
        includeSubmissionNumber: true,
        includeRespondentCode: true,
        includeCollectionMethod: true,
        includeSubmittedAt: true,
      },
    });

    const buffer =
      typeof payload.body === "string"
        ? Buffer.from(payload.body, "utf8")
        : Buffer.from(payload.body);

    if (buffer.length > TELEGRAM_MAX_FILE_BYTES) {
      await sendTooLargeMessage(chatId, "This form export", `form:${form.id}`);
      return;
    }

    await logActivity({
      userId: user.id,
      action: "FORM_DATA_EXPORTED",
      description: `User exported ${payload.selectedRowCount} responses for form "${form.title}" in ${format} format via Telegram bot.`,
      resourceId: form.id,
      resourceType: "Study",
      metadata: {
        rowCount: payload.selectedRowCount,
        totalRows: form.responses.length,
        columnCount: payload.selectedColumnCount,
        format,
        channel: "telegram",
      },
    });

    const formatLabel = format === "csv" ? "CSV" : "Excel (.xlsx)";
    const result = await sendTelegramDocument(
      chatId,
      buffer,
      payload.filename,
      payload.contentType,
      {
        captionHtml: `<b>${escapeTelegramHtml(form.title)}</b>\nForm responses (${formatLabel}) · ${payload.selectedRowCount} responses`,
        keyboard: [
          [
            { text: "Back to Form", callbackData: `form:${form.id}` },
            { text: "Menu", callbackData: "menu" },
          ],
        ],
      }
    );

    if (!result.ok) {
      await sendTelegramMessage(
        chatId,
        "Could not deliver the export file via Telegram. Please try downloading it on tinat.et.",
        { keyboard: [[{ text: "Back", callbackData: `form:${form.id}` }, { text: "Menu", callbackData: "menu" }]] }
      );
    }
  } catch (error) {
    console.error("[Telegram] Form export error:", error);
    await sendTelegramMessage(chatId, "Failed to generate the form export. Please try again.", {
      keyboard: [[{ text: "Back", callbackData: `form:${form.id}` }, { text: "Menu", callbackData: "menu" }]],
    });
  }
}

export async function sendStudyExportToTelegram(
  chatId: string,
  user: BotUserContext,
  studyId: string,
  format: StudyExportFormat
): Promise<void> {
  if (user.role !== "RESEARCHER" && user.role !== "ADMIN") {
    await sendTelegramMessage(chatId, "Study dataset exports are available to Researchers and Admins only.", {
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    });
    return;
  }

  const studyRecord = await prisma.study.findFirst({
    where: { id: studyId, ...NON_FORM_STUDY_WHERE },
    select: { id: true, title: true, researcherId: true, _count: { select: { responses: true } } },
  });

  if (!studyRecord || (studyRecord.researcherId !== user.id && user.role !== "ADMIN")) {
    await sendTelegramMessage(chatId, "Study not found or you do not have access.", {
      keyboard: [[{ text: "My Studies", callbackData: "my_studies" }, { text: "Menu", callbackData: "menu" }]],
    });
    return;
  }

  if (
    (format === "spss" || format === "r" || format === "stata") &&
    studyRecord._count.responses === 0
  ) {
    await sendTelegramMessage(
      chatId,
      `<b>${escapeTelegramHtml(studyRecord.title)}</b> has 0 responses yet. Collect at least 1 response before exporting ${format.toUpperCase()}.`,
      {
        keyboard: [
          [
            { text: "Export Options", callbackData: `export_study:${studyRecord.id}` },
            { text: "Menu", callbackData: "menu" },
          ],
        ],
      }
    );
    return;
  }

  try {
    const slug = studyExportSlug(studyRecord.title);
    let buffer: Buffer;
    let filename: string;
    let mimeType: string;
    let label: string;
    let rowCount = studyRecord._count.responses;

    if (format === "csv") {
      const { study, deidentified } = await loadDeidentifiedStudyExport(studyId);
      const csv = buildStudyCsvContent(study, deidentified);
      buffer = Buffer.from(csv, "utf8");
      filename = `${slug}_deidentified.csv`;
      mimeType = "text/csv; charset=utf-8";
      label = "CSV (de-identified)";
      rowCount = study.responses.length;
    } else if (format === "xlsx") {
      const { study, deidentified } = await loadDeidentifiedStudyExport(studyId);
      buffer = buildStudyExcelBuffer(study, deidentified);
      filename = `${slug}_deidentified.xlsx`;
      mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
      label = "Excel (.xlsx) + Codebook";
      rowCount = study.responses.length;
    } else if (format === "spss") {
      const dataset = await loadStudyAnalysisDataset(studyId);
      buffer = Buffer.from(await buildSpssExport(dataset));
      filename = `${slug}-cleaned.sav`;
      mimeType = "application/x-spss-sav";
      label = "SPSS (.sav)";
      rowCount = dataset.responseCount;
    } else if (format === "r") {
      const dataset = await loadStudyAnalysisDataset(studyId);
      const artifacts = await buildRExportArtifacts(dataset);
      const archive = createRExportArchive(artifacts);
      const bufferPromise = collectStreamBuffer(archive);
      const [zipBuffer] = await Promise.all([bufferPromise, archive.finalize()]);
      buffer = zipBuffer;
      filename = `${slug}-r.zip`;
      mimeType = "application/zip";
      label = "R Bundle (.zip)";
      rowCount = dataset.responseCount;
    } else {
      const dataset = await loadStudyAnalysisDataset(studyId);
      const artifacts = await buildStataArtifacts(dataset);
      const archive = archiver("zip", { zlib: { level: 9 } });
      const bufferPromise = collectStreamBuffer(archive);
      archive.append(Buffer.from(artifacts.dataset), { name: "dataset.dta" });
      archive.append(artifacts.analysisDo, { name: "analysis.do" });
      archive.append(artifacts.variableMapCsv, { name: "variable_map.csv" });
      const [zipBuffer] = await Promise.all([bufferPromise, archive.finalize()]);
      buffer = zipBuffer;
      filename = `${slug}-stata.zip`;
      mimeType = "application/zip";
      label = "Stata Bundle (.zip)";
      rowCount = dataset.responseCount;
    }

    if (buffer.length > TELEGRAM_MAX_FILE_BYTES) {
      await sendTooLargeMessage(chatId, `${label} export`, `export_study:${studyRecord.id}`);
      return;
    }

    await logActivity({
      userId: user.id,
      action: "STUDY_DATA_EXPORTED",
      description: `User ${user.name} exported ${rowCount} responses for study "${studyRecord.title}" in ${format.toUpperCase()} format via Telegram bot.`,
      resourceId: studyRecord.id,
      resourceType: "Study",
      metadata: {
        rowCount,
        format: format.toUpperCase(),
        channel: "telegram",
      },
    });

    const result = await sendTelegramDocument(chatId, buffer, filename, mimeType, {
      captionHtml: `<b>${escapeTelegramHtml(studyRecord.title)}</b>\n${label} · ${rowCount} responses (coded &amp; de-identified)`,
      keyboard: [
        [
          { text: "Other Formats", callbackData: `export_study:${studyRecord.id}` },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    });

    if (!result.ok) {
      await sendTelegramMessage(
        chatId,
        "Could not deliver the export file via Telegram. Please try downloading it from Analysis Studio on tinat.et.",
        {
          keyboard: [
            [
              { text: "Other Formats", callbackData: `export_study:${studyRecord.id}` },
              { text: "Menu", callbackData: "menu" },
            ],
          ],
        }
      );
    }
  } catch (error) {
    console.error(`[Telegram] Study ${format} export error:`, error);
    await sendTelegramMessage(
      chatId,
      `Could not generate the ${format.toUpperCase()} export right now. Try CSV/Excel or download it from tinat.et.`,
      {
        keyboard: [
          [
            { text: "Other Formats", callbackData: `export_study:${studyRecord.id}` },
            { text: "Menu", callbackData: "menu" },
          ],
        ],
      }
    );
  }
}
