import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import {
  deidentifyDataset,
  type DeidentifiedExportResult,
} from "@/lib/export/deidentify";
import {
  MAX_RESEARCH_EXPORT_RESPONSES,
  ResearchDatasetExportError,
  type StudyDataset,
} from "@/lib/projects/projectDatasetExport";
import type { StudyOperationalizedScore } from "@/lib/export/studyDataset";

const MAX_SELECTED_QUESTIONS = 500;
const MAX_OPERATIONALIZED_SCORES = 50;
const MAX_ITEMS_PER_SCORE = 20;

export interface StudyExportSelection {
  includedResponseIds?: string[];
  includedQuestionIds?: string[];
  includeRespondentCode: boolean;
  includeSubmittedAt: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses and validates optional row and column selection parameters for study data exports.
 */
export function parseStudyExportSelection(
  value: unknown,
  options: { requireResponseIds?: boolean } = {}
): StudyExportSelection {
  if (!isRecord(value)) {
    throw new ResearchDatasetExportError("A valid export request is required.", 400);
  }

  let includedResponseIds: string[] | undefined;
  if (value.includedResponseIds !== undefined) {
    if (!Array.isArray(value.includedResponseIds)) {
      throw new ResearchDatasetExportError(
        `Select between 1 and ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} unique responses to export.`,
        400
      );
    }
    const validResponseIds = value.includedResponseIds.filter(
      (id): id is string =>
        typeof id === "string" && id.length > 0 && id.length <= 128
    );
    if (
      value.includedResponseIds.length === 0 ||
      value.includedResponseIds.length > MAX_RESEARCH_EXPORT_RESPONSES ||
      validResponseIds.length !== value.includedResponseIds.length ||
      new Set(validResponseIds).size !== value.includedResponseIds.length
    ) {
      throw new ResearchDatasetExportError(
        `Select between 1 and ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} unique responses to export.`,
        value.includedResponseIds.length > MAX_RESEARCH_EXPORT_RESPONSES ? 413 : 400
      );
    }
    includedResponseIds = validResponseIds;
  } else if (options.requireResponseIds) {
    throw new ResearchDatasetExportError(
      `Select between 1 and ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} unique responses to export.`,
      400
    );
  }

  let includedQuestionIds: string[] | undefined;
  if (value.includedQuestionIds !== undefined) {
    if (!Array.isArray(value.includedQuestionIds)) {
      throw new ResearchDatasetExportError("Invalid column selection.", 400);
    }
    const validQuestionIds = value.includedQuestionIds.filter(
      (id): id is string =>
        typeof id === "string" && id.length > 0 && id.length <= 128
    );
    if (
      value.includedQuestionIds.length > MAX_SELECTED_QUESTIONS ||
      validQuestionIds.length !== value.includedQuestionIds.length ||
      new Set(validQuestionIds).size !== value.includedQuestionIds.length
    ) {
      throw new ResearchDatasetExportError("Invalid column selection.", 400);
    }
    includedQuestionIds = validQuestionIds;
  }

  const includeRespondentCode = value.includeRespondentCode !== false;
  const includeSubmittedAt = value.includeSubmittedAt !== false;

  if (
    !includeRespondentCode &&
    !includeSubmittedAt &&
    includedQuestionIds !== undefined &&
    includedQuestionIds.length === 0
  ) {
    throw new ResearchDatasetExportError("Select at least 1 column to export.", 400);
  }

  return {
    includedResponseIds,
    includedQuestionIds,
    includeRespondentCode,
    includeSubmittedAt,
  };
}

/**
 * Parses and validates optional operationalized composite score definitions for dataset exports.
 */
export function parseOperationalizedScores(
  value: unknown
): StudyOperationalizedScore[] {
  if (!isRecord(value) || value.operationalizedScores === undefined) {
    return [];
  }
  const rawScores = value.operationalizedScores;
  if (!Array.isArray(rawScores) || rawScores.length > MAX_OPERATIONALIZED_SCORES) {
    throw new ResearchDatasetExportError(
      `An export can include at most ${MAX_OPERATIONALIZED_SCORES} operationalized variables.`,
      400
    );
  }

  return rawScores.map((item): StudyOperationalizedScore => {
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
  });
}

/**
 * Filters a de-identified tabular export result to only the requested columns.
 */
export function filterDeidentifiedColumns(
  deidentified: DeidentifiedExportResult,
  selection: Pick<
    StudyExportSelection,
    "includedQuestionIds" | "includeRespondentCode" | "includeSubmittedAt"
  >
): DeidentifiedExportResult {
  const questionSet = selection.includedQuestionIds
    ? new Set(selection.includedQuestionIds)
    : null;

  const keptColumns = deidentified.codebook.columns.filter((col) => {
    if (!col.originalQuestionId) {
      if (col.header === "Respondent Code") return selection.includeRespondentCode;
      if (col.header === "Submission Timestamp") return selection.includeSubmittedAt;
      return true;
    }
    return questionSet === null || questionSet.has(col.originalQuestionId);
  });

  if (keptColumns.length === 0) {
    throw new ResearchDatasetExportError("Select at least 1 column to export.", 400);
  }

  const keptHeaders = keptColumns.map((col) => col.header);
  const keptRows = deidentified.rows.map((row) => {
    const filtered: Record<string, string | number> = {};
    for (const header of keptHeaders) {
      filtered[header] = row[header] ?? "";
    }
    return filtered;
  });

  return {
    headers: keptHeaders,
    rows: keptRows,
    codebook: {
      ...deidentified.codebook,
      columns: keptColumns,
    },
  };
}

/**
 * Filters an R / Stata / SPSS StudyDataset to only the requested columns.
 */
export function filterStudyDatasetColumns(
  dataset: StudyDataset,
  selection: Pick<
    StudyExportSelection,
    "includedQuestionIds" | "includeRespondentCode" | "includeSubmittedAt"
  >
): StudyDataset {
  const questionSet = selection.includedQuestionIds
    ? new Set(selection.includedQuestionIds)
    : null;

  const keptIndices: number[] = [];
  dataset.columns.forEach((col, index) => {
    if (col.originalName === "Respondent Code") {
      if (selection.includeRespondentCode) keptIndices.push(index);
      return;
    }
    if (col.originalName === "Submission Timestamp") {
      if (selection.includeSubmittedAt) keptIndices.push(index);
      return;
    }
    const qId = col.question?.id;
    if (!qId || qId.startsWith("operationalized_")) {
      keptIndices.push(index);
      return;
    }
    if (questionSet === null || questionSet.has(qId)) {
      keptIndices.push(index);
    }
  });

  if (keptIndices.length === 0) {
    throw new ResearchDatasetExportError("Select at least 1 column to export.", 400);
  }

  return {
    ...dataset,
    columns: keptIndices.map((idx) => dataset.columns[idx]),
    rows: dataset.rows.map((row) => keptIndices.map((idx) => row[idx])),
  };
}

/**
 * Loads a study's responses (optionally filtered to specific response IDs),
 * runs them through the de-identification engine, and filters columns.
 */
export async function loadDeidentifiedStudyExport(
  studyId: string,
  selection: StudyExportSelection = {
    includeRespondentCode: true,
    includeSubmittedAt: true,
  }
) {
  if (
    selection.includedResponseIds &&
    selection.includedResponseIds.length > MAX_RESEARCH_EXPORT_RESPONSES
  ) {
    throw new ResearchDatasetExportError(
      `This export is limited to ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} responses.`,
      413
    );
  }

  const study = await prisma.study.findUnique({
    where: { id: studyId },
    include: {
      questions: {
        include: { rows: true, options: true },
        orderBy: { order: "asc" },
      },
      responses: {
        ...(selection.includedResponseIds
          ? { where: { id: { in: selection.includedResponseIds } } }
          : {}),
        include: { answers: true },
        orderBy: { submittedAt: "asc" },
        take: MAX_RESEARCH_EXPORT_RESPONSES + 1,
      },
    },
  });

  if (!study) {
    throw new ResearchDatasetExportError("Study not found.", 404);
  }
  if (study.responses.length > MAX_RESEARCH_EXPORT_RESPONSES) {
    throw new ResearchDatasetExportError(
      `This export is limited to ${MAX_RESEARCH_EXPORT_RESPONSES.toLocaleString()} responses.`,
      413
    );
  }
  if (selection.includedResponseIds && study.responses.length === 0) {
    throw new ResearchDatasetExportError(
      "No matching responses were found in your selection.",
      400
    );
  }

  const rawResponses = study.responses.map((resp) => {
    const answersMap: Record<string, string | number | null> = {};
    for (const ans of resp.answers) {
      if (ans.numberValue !== null) {
        answersMap[ans.questionId] = ans.numberValue;
      } else if (ans.textValue) {
        try {
          const parsed = JSON.parse(ans.textValue);
          answersMap[ans.questionId] = Array.isArray(parsed)
            ? parsed.join("; ")
            : ans.textValue;
        } catch {
          answersMap[ans.questionId] = ans.textValue;
        }
      }
    }
    return {
      id: resp.id,
      respondentCode: resp.respondentCode,
      submittedAt: resp.submittedAt,
      answers: answersMap,
    };
  });

  const deidentifiedFull = deidentifyDataset({
    study: { id: study.id, title: study.title, objective: study.objective },
    questions: study.questions.map((q) => ({
      id: q.id,
      text: q.text,
      type: q.type,
      options: q.options,
      rows: q.rows,
    })),
    responses: rawResponses,
    options: { minCellSize: 5, generalizeGeography: true, bandAges: true },
  });

  const deidentified = filterDeidentifiedColumns(deidentifiedFull, selection);

  return { study, deidentified };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""').replace(/\r?\n/g, " ")}"`;
}

export function buildStudyCsvContent(
  study: { id: string; title: string; responses: { length: number } },
  deidentified: DeidentifiedExportResult
): string {
  const codebookComments = [
    `# ==============================================================================`,
    `# TINAT DE-IDENTIFIED DATA EXPORT & CODEBOOK`,
    `# Study Title: ${study.title}`,
    `# Study ID: ${study.id}`,
    `# Exported Responses: ${study.responses.length}`,
    `# Exported Columns: ${deidentified.headers.length}`,
    `# Generated At: ${new Date().toISOString()}`,
    `# Privacy Regulation: Ethiopian Personal Data Protection Proclamation 1321/2024`,
    `# De-identification Rules:`,
    `#  1. Direct Identifiers: Names, emails, phones, user IDs, Fayda IDs, and IP/fingerprints removed.`,
    `#  2. Pseudonymization: Coded with secure, random Respondent Codes.`,
    `#  3. Age Banding: Numerical ages grouped into discrete demographic brackets.`,
    `#  4. Small-Cell Suppression: Categories with count < 5 suppressed to prevent re-identification.`,
    `#  5. Free-Text Notice: Columns marked [FREE_TEXT_NEEDS_REVIEW] require manual review prior to release.`,
    `# ==============================================================================`,
  ];

  return [
    ...codebookComments,
    deidentified.headers.map(escapeCsvCell).join(","),
    ...deidentified.rows.map((row) =>
      deidentified.headers.map((h) => escapeCsvCell(row[h] ?? "")).join(",")
    ),
  ].join("\n");
}

export function buildStudyExcelBuffer(
  study: {
    id: string;
    title: string;
    status: string;
    fundingType: string;
    questions: { length: number };
    responses: { length: number };
  },
  deidentified: DeidentifiedExportResult
): Buffer {
  const responseSheetData = deidentified.rows.map((row, idx) => ({
    "Record #": idx + 1,
    ...row,
  }));

  const codebookSheetData = deidentified.codebook.columns.map((col, idx) => ({
    "Col #": idx + 1,
    "Column Header": col.header,
    "Original Question Text": col.originalText || "N/A (System Field)",
    "Data Type": col.type,
    "De-identification Transformations": col.transformations.join(" | "),
  }));

  const summarySheetData = [
    { Parameter: "Study Title", Value: study.title },
    { Parameter: "Study ID", Value: study.id },
    { Parameter: "Study Status", Value: study.status },
    { Parameter: "Exported Responses", Value: study.responses.length },
    { Parameter: "Exported Columns", Value: deidentified.headers.length },
    { Parameter: "Total Study Questions", Value: study.questions.length },
    { Parameter: "Funding Type", Value: study.fundingType },
    { Parameter: "Small-Cell Threshold (k)", Value: 5 },
    { Parameter: "Cells Suppressed (<5 count)", Value: deidentified.codebook.suppressedCellsCount },
    { Parameter: "Export Timestamp", Value: new Date().toISOString() },
    { Parameter: "Legal Framework", Value: "Ethiopian Personal Data Protection Proclamation 1321/2024" },
    { Parameter: "Regulatory Notice", Value: deidentified.codebook.disclaimer },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(responseSheetData),
    "De-Identified Responses"
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(codebookSheetData),
    "Codebook"
  );
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(summarySheetData),
    "Summary & Notice"
  );

  return XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  }) as Buffer;
}
