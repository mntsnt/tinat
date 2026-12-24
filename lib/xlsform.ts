import * as XLSX from "xlsx";
import type { FieldFormSchema, FieldQuestionSchema, LocalizedText } from "./fieldCollection";

export type XLSFormValidationItem = {
  severity: "error" | "warning";
  sheet: string;
  row?: number;
  message: string;
};

const TYPE_MAP: Record<string, FieldQuestionSchema["type"]> = {
  text: "text",
  integer: "integer",
  decimal: "decimal",
  date: "date",
  geopoint: "geopoint",
  note: "note",
  begin_repeat: "repeat_group",
  begin_group: "text",
};

export function parseLocalizedLabel(row: Record<string, unknown>): LocalizedText {
  const label: LocalizedText = {};
  for (const [key, value] of Object.entries(row)) {
    const match = key.toLowerCase().match(/^label(?:::(.+))?$/);
    if (!match || value === undefined || value === null) continue;
    const language = (match[1] || "default").toLowerCase();
    if (language.includes("english") || language === "en") label.en = String(value);
    else if (language.includes("amharic") || language === "am") label.am = String(value);
    else if (language.includes("afaan") || language.includes("oromo") || language === "om") label.om = String(value);
    else if (language.includes("tigrinya") || language === "ti") label.ti = String(value);
    else if (language.includes("somali") || language === "so") label.so = String(value);
    else if (!match[1]) label.default = String(value);
  }
  label.default = label.default || label.en || Object.values(label)[0];
  return label;
}

function parseConstraintMessages(row: Record<string, unknown>): LocalizedText {
  const messages: LocalizedText = {};
  Object.entries(row).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const lower = key.toLowerCase();
    if (!lower.startsWith("constraint_message")) return;
    if (lower.includes("amharic") || lower.endsWith("::am")) messages.am = String(value);
    else if (lower.includes("oromo") || lower.endsWith("::om")) messages.om = String(value);
    else if (lower.includes("tigrinya") || lower.endsWith("::ti")) messages.ti = String(value);
    else if (lower.includes("somali") || lower.endsWith("::so")) messages.so = String(value);
    else if (lower.includes("english") || lower === "constraint_message") messages.default = String(value);
  });
  return messages;
}

export function parseXLSForm(buffer: ArrayBuffer): { schema: FieldFormSchema; validation: XLSFormValidationItem[] } {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  const validation: XLSFormValidationItem[] = [];
  for (const requiredSheet of ["survey", "choices", "settings"]) {
    if (!workbook.SheetNames.includes(requiredSheet)) {
      validation.push({ severity: "error", sheet: requiredSheet, message: `Required sheet "${requiredSheet}" is missing.` });
    }
  }
  if (!workbook.Sheets.survey || !workbook.Sheets.choices) {
    return { schema: { id: "", title: { default: "" }, revision: 1, languages: ["en"], questions: [] }, validation };
  }

  const survey = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.survey, { defval: "" });
  const choices = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.choices, { defval: "" });
  const settings = workbook.Sheets.settings
    ? XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets.settings, { defval: "" })[0] || {}
    : {};

  const choicesByList = new Map<string, Array<{ name: string; label?: LocalizedText; parentValue?: string }>>();
  choices.forEach((choice) => {
    const listName = String(choice.list_name || choice["list name"] || "").trim();
    if (!listName) return;
    const option = {
      name: String(choice.name || "").trim(),
      label: parseLocalizedLabel(choice),
      parentValue: choice.parent ? String(choice.parent) : undefined,
    };
    choicesByList.set(listName, [...(choicesByList.get(listName) || []), option]);
  });

  const questions: FieldQuestionSchema[] = [];
  const stack: Array<{ question: FieldQuestionSchema; end: "end_group" | "end_repeat" }> = [];

  survey.forEach((row, index) => {
    const type = String(row.type || "").trim();
    const name = String(row.name || "").trim();
    if (!type) {
      validation.push({ severity: "warning", sheet: "survey", row: index + 2, message: "Survey row has no type." });
      return;
    }
    if (type === "end_repeat" || type === "end_group") {
      if (stack.length) stack.pop();
      return;
    }

    const selectMatch = type.match(/^select_(one|multiple)\s+(.+)$/);
    if (selectMatch) {
      const listName = selectMatch[2].trim();
      const multiple = selectMatch[1] === "multiple";
      const question: FieldQuestionSchema = {
        id: name || `question_${index + 1}`,
        name: name || `question_${index + 1}`,
        type: multiple ? "select_multiple" : "select_one",
        label: parseLocalizedLabel(row),
        required: String(row.required || "").toLowerCase() === "yes",
        relevant: row.relevant ? String(row.relevant) : undefined,
        options: choicesByList.get(listName) || [],
      };
      if (row.constraint) {
        question.constraint = {
          expression: String(row.constraint),
          severity: String(row.constraint_message || "").toLowerCase().includes("warning") ? "soft" : "hard",
          messages: parseConstraintMessages(row),
        };
      }
      appendQuestion(questions, stack, question);
      return;
    }

    if (type.startsWith("begin_repeat")) {
      const question: FieldQuestionSchema = {
        id: name || `repeat_${index + 1}`, name: name || `repeat_${index + 1}`, type: "repeat_group",
        label: parseLocalizedLabel(row), relevant: row.relevant ? String(row.relevant) : undefined, children: [],
      };
      appendQuestion(questions, stack, question);
      stack.push({ question, end: "end_repeat" });
      return;
    }
    if (type.startsWith("begin_group")) {
      const question: FieldQuestionSchema = {
        id: name || `group_${index + 1}`, name: name || `group_${index + 1}`, type: "text",
        label: parseLocalizedLabel(row), relevant: row.relevant ? String(row.relevant) : undefined, children: [],
      };
      appendQuestion(questions, stack, question);
      stack.push({ question, end: "end_group" });
      return;
    }

    const mapped = TYPE_MAP[type];
    if (!mapped) {
      validation.push({ severity: "error", sheet: "survey", row: index + 2, message: `Unsupported XLSForm type "${type}".` });
      return;
    }
    const question: FieldQuestionSchema = {
      id: name || `question_${index + 1}`,
      name: name || `question_${index + 1}`,
      type: mapped,
      label: parseLocalizedLabel(row),
      required: String(row.required || "").toLowerCase() === "yes",
      relevant: row.relevant ? String(row.relevant) : undefined,
    };
    if (row.constraint) {
      question.constraint = { expression: String(row.constraint), severity: "hard", messages: parseConstraintMessages(row) };
    }
    appendQuestion(questions, stack, question);
  });

  if (stack.length) validation.push({ severity: "error", sheet: "survey", message: "A begin_group/begin_repeat is missing its matching end row." });

  const title = String(settings.form_title || settings.title || "Imported XLSForm");
  return {
    schema: { id: String(settings.form_id || ""), title: { default: title, en: title }, revision: 1, languages: ["en"], questions },
    validation,
  };
}

function appendQuestion(top: FieldQuestionSchema[], stack: Array<{ question: FieldQuestionSchema; end: string }>, question: FieldQuestionSchema) {
  if (!stack.length) top.push(question);
  else (stack[stack.length - 1].question.children ||= []).push(question);
}

export function exportXLSForm(schema: FieldFormSchema): ArrayBuffer {
  const surveyRows: Record<string, unknown>[] = [];
  const choicesRows: Record<string, unknown>[] = [];
  const flatten = (questions: FieldQuestionSchema[]) => {
    questions.forEach((question) => {
      if (question.type === "repeat_group") {
        surveyRows.push({ type: "begin_repeat", name: question.name, label: question.label?.default || "", relevant: question.relevant || "" });
        flatten(question.children || []);
        surveyRows.push({ type: "end_repeat" });
        return;
      }
      const type = question.type === "select_one" ? "select_one" : question.type === "select_multiple" ? "select_multiple" : question.type;
      const listName = question.options?.length ? `${question.name}_choices` : "";
      surveyRows.push({
        type: question.options?.length ? `${type} ${listName}` : type,
        name: question.name,
        label: question.label?.default || "",
        required: question.required ? "yes" : "no",
        relevant: question.relevant || "",
        constraint: question.constraint?.expression || "",
        "constraint_message": question.constraint?.messages?.default || "",
      });
      question.options?.forEach((option) => choicesRows.push({ list_name: listName, name: option.name, label: option.label?.default || option.name }));
    });
  };
  flatten(schema.questions);

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(surveyRows), "survey");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(choicesRows), "choices");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ form_title: schema.title.default || schema.title.en || "Tinat Form", form_id: schema.id }]), "settings");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
