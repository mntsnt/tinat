import * as XLSX from "xlsx";

export type FormExportFormat = "xlsx" | "csv";

export type FormAnswerFilterOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "gte"
  | "lte"
  | "is_present"
  | "is_missing";

export interface FormAnswerFilterRule {
  questionId: string;
  operator: FormAnswerFilterOperator;
  value?: string;
}

export interface FormExportQuestion {
  id: string;
  text: string;
  type: string;
}

export interface FormExportAnswer {
  questionId: string;
  textValue: string | null;
  numberValue: number | null;
}

export interface FormExportResponseItem {
  id: string;
  respondentCode: string;
  collectionMethod: string;
  submittedAt: string | Date;
  answers: FormAnswerFilterInputAnswer[];
}

export type FormAnswerFilterInputAnswer = FormExportAnswer;

export interface FormExportSelection {
  format: FormExportFormat;
  includedResponseIds?: string[];
  includedQuestionIds?: string[];
  includeSubmissionNumber: boolean;
  includeRespondentCode: boolean;
  includeCollectionMethod: boolean;
  includeSubmittedAt: boolean;
  searchQuery?: string;
  dateFrom?: string;
  dateTo?: string;
  answerFilter?: FormAnswerFilterRule | null;
}

const MAX_FORM_EXPORT_ROWS = 50_000;
const MAX_FORM_EXPORT_COLS = 500;

export class FormExportValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "FormExportValidationError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const ALLOWED_OPERATORS = new Set<FormAnswerFilterOperator>([
  "equals",
  "not_equals",
  "contains",
  "gte",
  "lte",
  "is_present",
  "is_missing",
]);

export function parseFormExportSelection(value: unknown): FormExportSelection {
  if (!isRecord(value)) {
    throw new FormExportValidationError("A valid export payload is required.", 400);
  }

  const format: FormExportFormat = value.format === "csv" ? "csv" : "xlsx";

  let includedResponseIds: string[] | undefined;
  if (value.includedResponseIds !== undefined) {
    if (!Array.isArray(value.includedResponseIds)) {
      throw new FormExportValidationError("Invalid row selection.", 400);
    }
    const valid = value.includedResponseIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 128
    );
    if (
      valid.length === 0 ||
      valid.length !== value.includedResponseIds.length ||
      new Set(valid).size !== valid.length ||
      valid.length > MAX_FORM_EXPORT_ROWS
    ) {
      throw new FormExportValidationError("Select at least 1 valid response row to export.", 400);
    }
    includedResponseIds = valid;
  }

  let includedQuestionIds: string[] | undefined;
  if (value.includedQuestionIds !== undefined) {
    if (!Array.isArray(value.includedQuestionIds)) {
      throw new FormExportValidationError("Invalid column selection.", 400);
    }
    const valid = value.includedQuestionIds.filter(
      (id): id is string => typeof id === "string" && id.trim().length > 0 && id.length <= 128
    );
    if (
      valid.length !== value.includedQuestionIds.length ||
      new Set(valid).size !== valid.length ||
      valid.length > MAX_FORM_EXPORT_COLS
    ) {
      throw new FormExportValidationError("Invalid column selection.", 400);
    }
    includedQuestionIds = valid;
  }

  const includeSubmissionNumber = value.includeSubmissionNumber !== false;
  const includeRespondentCode = value.includeRespondentCode !== false;
  const includeCollectionMethod = value.includeCollectionMethod !== false;
  const includeSubmittedAt = value.includeSubmittedAt !== false;

  if (
    !includeSubmissionNumber &&
    !includeRespondentCode &&
    !includeCollectionMethod &&
    !includeSubmittedAt &&
    includedQuestionIds !== undefined &&
    includedQuestionIds.length === 0
  ) {
    throw new FormExportValidationError("Select at least 1 column to export.", 400);
  }

  let answerFilter: FormAnswerFilterRule | null = null;
  if (isRecord(value.answerFilter) && typeof value.answerFilter.questionId === "string" && value.answerFilter.questionId.trim()) {
    const op = value.answerFilter.operator;
    if (typeof op === "string" && ALLOWED_OPERATORS.has(op as FormAnswerFilterOperator)) {
      answerFilter = {
        questionId: value.answerFilter.questionId.trim(),
        operator: op as FormAnswerFilterOperator,
        value: typeof value.answerFilter.value === "string" ? value.answerFilter.value : "",
      };
    }
  }

  return {
    format,
    includedResponseIds,
    includedQuestionIds,
    includeSubmissionNumber,
    includeRespondentCode,
    includeCollectionMethod,
    includeSubmittedAt,
    searchQuery: typeof value.searchQuery === "string" ? value.searchQuery.trim() : "",
    dateFrom: typeof value.dateFrom === "string" ? value.dateFrom.trim() : "",
    dateTo: typeof value.dateTo === "string" ? value.dateTo.trim() : "",
    answerFilter,
  };
}

export function extractFormAnswerDisplay(answer: FormExportAnswer | undefined): string {
  if (!answer) return "";
  if (answer.textValue !== null && answer.textValue !== undefined && String(answer.textValue).trim() !== "") {
    return String(answer.textValue).trim();
  }
  if (answer.numberValue !== null && answer.numberValue !== undefined && Number.isFinite(answer.numberValue)) {
    return String(answer.numberValue);
  }
  return "";
}

function extractFormAnswerNumber(answer: FormExportAnswer | undefined): number | null {
  if (!answer) return null;
  if (answer.numberValue !== null && answer.numberValue !== undefined && Number.isFinite(answer.numberValue)) {
    return answer.numberValue;
  }
  if (answer.textValue !== null && answer.textValue !== undefined && answer.textValue.trim() !== "") {
    const num = Number(answer.textValue.trim());
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

export function filterFormResponses<T extends FormExportResponseItem>(
  responses: T[],
  criteria: {
    searchQuery?: string;
    dateFrom?: string;
    dateTo?: string;
    answerFilter?: FormAnswerFilterRule | null;
  }
): T[] {
  const needle = (criteria.searchQuery || "").trim().toLowerCase();
  const fromTime = criteria.dateFrom ? new Date(`${criteria.dateFrom}T00:00:00`).getTime() : null;
  const toTime = criteria.dateTo ? new Date(`${criteria.dateTo}T23:59:59.999`).getTime() : null;
  const rule = criteria.answerFilter;

  return responses.filter((resp) => {
    const submittedMs = new Date(resp.submittedAt).getTime();
    if (fromTime !== null && Number.isFinite(fromTime) && submittedMs < fromTime) {
      return false;
    }
    if (toTime !== null && Number.isFinite(toTime) && submittedMs > toTime) {
      return false;
    }

    if (needle) {
      const codeMatch = resp.respondentCode.toLowerCase().includes(needle);
      const methodMatch = resp.collectionMethod.toLowerCase().includes(needle);
      const answerMatch = resp.answers.some((ans) =>
        extractFormAnswerDisplay(ans).toLowerCase().includes(needle)
      );
      if (!codeMatch && !methodMatch && !answerMatch) return false;
    }

    if (rule && rule.questionId) {
      const ans = resp.answers.find((a) => a.questionId === rule.questionId);
      const text = extractFormAnswerDisplay(ans);
      const isEmpty = text === "";
      const targetVal = (rule.value ?? "").trim();

      switch (rule.operator) {
        case "is_present":
          if (isEmpty) return false;
          break;
        case "is_missing":
          if (!isEmpty) return false;
          break;
        case "equals":
          if (text.toLowerCase() !== targetVal.toLowerCase()) return false;
          break;
        case "not_equals":
          if (text.toLowerCase() === targetVal.toLowerCase()) return false;
          break;
        case "contains":
          if (!text.toLowerCase().includes(targetVal.toLowerCase())) return false;
          break;
        case "gte": {
          const n = extractFormAnswerNumber(ans);
          const threshold = Number(targetVal);
          if (!Number.isFinite(threshold) || n === null || n < threshold) return false;
          break;
        }
        case "lte": {
          const n = extractFormAnswerNumber(ans);
          const threshold = Number(targetVal);
          if (!Number.isFinite(threshold) || n === null || n > threshold) return false;
          break;
        }
      }
    }

    return true;
  });
}

function resolveUniqueQuestionHeaders(questions: FormExportQuestion[]): Map<string, string> {
  const headerByQuestionId = new Map<string, string>();
  const used = new Map<string, number>();

  for (const q of questions) {
    const base = q.text.trim() || `Question ${q.id.slice(0, 6)}`;
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    headerByQuestionId.set(q.id, count === 0 ? base : `${base} (${count + 1})`);
  }

  return headerByQuestionId;
}

export function buildFormExportRows(params: {
  questions: FormExportQuestion[];
  responses: FormExportResponseItem[];
  selection: FormExportSelection;
}): {
  rows: Array<Record<string, string | number>>;
  selectedQuestions: FormExportQuestion[];
  selectedRowCount: number;
  selectedColumnCount: number;
} {
  const { questions, responses, selection } = params;

  const selectedQuestions = selection.includedQuestionIds
    ? (() => {
        const idSet = new Set(selection.includedQuestionIds);
        return questions.filter((q) => idSet.has(q.id));
      })()
    : questions;

  const headerByQId = resolveUniqueQuestionHeaders(selectedQuestions);

  // Filter rows: explicit includedResponseIds takes precedence; otherwise filter rules
  let selectedResponses = responses;
  if (selection.includedResponseIds) {
    const byId = new Map(responses.map((r) => [r.id, r]));
    selectedResponses = selection.includedResponseIds
      .map((id) => byId.get(id))
      .filter((r): r is FormExportResponseItem => Boolean(r));
    if (selectedResponses.length === 0) {
      throw new FormExportValidationError("None of the selected response rows exist on this form.", 400);
    }
  } else if (selection.searchQuery || selection.dateFrom || selection.dateTo || selection.answerFilter) {
    selectedResponses = filterFormResponses(responses, selection);
  }

  const originalIndexById = new Map(responses.map((r, i) => [r.id, i + 1]));

  const rows: Array<Record<string, string | number>> = selectedResponses.map((resp, idx) => {
    const row: Record<string, string | number> = {};
    if (selection.includeSubmissionNumber) {
      row["Submission #"] = originalIndexById.get(resp.id) ?? idx + 1;
    }
    if (selection.includeRespondentCode) {
      row["Respondent Code"] = resp.respondentCode;
    }
    if (selection.includeCollectionMethod) {
      row["Collection Method"] = resp.collectionMethod;
    }
    if (selection.includeSubmittedAt) {
      row["Submitted At"] = new Date(resp.submittedAt).toLocaleString("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      });
    }

    for (const q of selectedQuestions) {
      const colHeader = headerByQId.get(q.id) || q.text;
      const ans = resp.answers.find((a) => a.questionId === q.id);
      if (!ans) {
        row[colHeader] = "";
      } else if (ans.numberValue !== null && ans.numberValue !== undefined && (ans.textValue === null || ans.textValue === "")) {
        row[colHeader] = ans.numberValue;
      } else if (ans.textValue !== null && ans.textValue !== undefined) {
        const numParsed = q.type === "NUMBER" || q.type === "LINEAR_SCALE" ? extractFormAnswerNumber(ans) : null;
        row[colHeader] = numParsed !== null ? numParsed : ans.textValue;
      } else if (ans.numberValue !== null && ans.numberValue !== undefined) {
        row[colHeader] = ans.numberValue;
      } else {
        row[colHeader] = "";
      }
    }

    return row;
  });

  const selectedColumnCount =
    (selection.includeSubmissionNumber ? 1 : 0) +
    (selection.includeRespondentCode ? 1 : 0) +
    (selection.includeCollectionMethod ? 1 : 0) +
    (selection.includeSubmittedAt ? 1 : 0) +
    selectedQuestions.length;

  return {
    rows,
    selectedQuestions,
    selectedRowCount: selectedResponses.length,
    selectedColumnCount,
  };
}

export function buildFormExportBinary(params: {
  formTitle: string;
  formDescription: string | null;
  totalFormResponses: number;
  questions: FormExportQuestion[];
  responses: FormExportResponseItem[];
  selection: FormExportSelection;
}): {
  body: string | Buffer;
  contentType: string;
  filename: string;
  selectedRowCount: number;
  selectedColumnCount: number;
} {
  const {
    formTitle,
    formDescription,
    totalFormResponses,
    questions,
    responses,
    selection,
  } = params;

  const { rows, selectedQuestions, selectedRowCount, selectedColumnCount } =
    buildFormExportRows({ questions, responses, selection });

  const headerByQId = resolveUniqueQuestionHeaders(selectedQuestions);
  const emptyTemplate: Record<string, string> = {};
  if (selection.includeSubmissionNumber) emptyTemplate["Submission #"] = "";
  if (selection.includeRespondentCode) emptyTemplate["Respondent Code"] = "";
  if (selection.includeCollectionMethod) emptyTemplate["Collection Method"] = "";
  if (selection.includeSubmittedAt) emptyTemplate["Submitted At"] = "";
  for (const q of selectedQuestions) {
    emptyTemplate[headerByQId.get(q.id) || q.text] = "";
  }

  const worksheet = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [emptyTemplate]);
  const sanitizedTitle = formTitle.replace(/[^a-zA-Z0-9_\-]/g, "_").substring(0, 50) || "tinat_form";

  if (selection.format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    return {
      body: csv,
      contentType: "text/csv; charset=utf-8",
      filename: `${sanitizedTitle}_responses.csv`,
      selectedRowCount,
      selectedColumnCount,
    };
  }

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Responses");

  const summaryData = [
    { Parameter: "Form Title", Value: formTitle },
    { Parameter: "Description", Value: formDescription || "N/A" },
    { Parameter: "Exported Rows", Value: `${selectedRowCount} / ${totalFormResponses}` },
    { Parameter: "Exported Columns", Value: `${selectedColumnCount} (${selectedQuestions.length} questions)` },
    { Parameter: "Exported At", Value: new Date().toISOString() },
  ];
  const summarySheet = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Overview");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return {
    body: buffer,
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `${sanitizedTitle}_responses.xlsx`,
    selectedRowCount,
    selectedColumnCount,
  };
}
