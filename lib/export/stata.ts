import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  ProjectDataset,
  ProjectDatasetCell,
  ProjectDatasetColumn,
} from "@/lib/projects/projectDatasetExport";

const STATA_DIRECT_TOKEN_TTL_MS = 15 * 60 * 1000;
const STATA_DIRECT_SCOPE = "stata-export";
const STATA_EPOCH_MS = Date.UTC(1960, 0, 1);
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_STATA_STRING_WIDTH = 2045;
const PREFER_NOT_TO_ANSWER = "PREFER_NOT_TO_ANSWER";

const STATA_RESERVED_WORDS = new Set([
  "_all",
  "_b",
  "_coef",
  "_cons",
  "_n",
  "_N",
  "_pi",
  "_pred",
  "_rc",
  "_skip",
  "_variables",
  "all",
  "by",
  "byte",
  "double",
  "float",
  "if",
  "in",
  "int",
  "long",
  "strL",
  "using",
  "with",
]);

interface StataDirectTokenPayload {
  projectId: string;
  scope: typeof STATA_DIRECT_SCOPE;
  expiresAt: number;
}

interface StataVariableMapEntry {
  originalName: string;
  stataName: string;
}

type StataCell = string | number | null | { missingTag: string };
type StataKind = "string" | "number" | "date" | "datetime" | "categorical";

interface StataValueLabel {
  value?: number;
  tag?: string;
  label: string;
}

interface StataVariable {
  name: string;
  label: string;
  kind: StataKind;
  format?: string;
  valueLabels: StataValueLabel[];
  categories?: Map<string, number>;
  storageWidth?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeStataVariableNames(
  originalNames: string[]
): StataVariableMapEntry[] {
  const usedNames = new Set<string>();

  return originalNames.map((originalName) => {
    let baseName = originalName
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9_]/g, "_")
      .replace(/_+/g, "_");
    if (!baseName) baseName = "var";
    if (!/^[A-Za-z_]/.test(baseName)) baseName = `v_${baseName}`;
    if (
      STATA_RESERVED_WORDS.has(baseName.toLowerCase()) ||
      /^str\d+$/i.test(baseName)
    ) {
      baseName = `v_${baseName}`;
    }
    baseName = baseName.slice(0, 32);

    let stataName = baseName;
    let suffix = 2;
    while (usedNames.has(stataName.toLowerCase())) {
      const suffixText = `_${suffix}`;
      stataName = `${baseName.slice(0, 32 - suffixText.length)}${suffixText}`;
      suffix += 1;
    }
    usedNames.add(stataName.toLowerCase());
    return { originalName, stataName };
  });
}

function truncateStataLabel(value: string): string {
  return Array.from(value).slice(0, 80).join("");
}

function isPreferNotToAnswer(value: ProjectDatasetCell): boolean {
  return (
    value === PREFER_NOT_TO_ANSWER ||
    value === "__PREFER_NOT_TO_ANSWER__"
  );
}

function isBlank(value: ProjectDatasetCell): boolean {
  return value === null || value === "";
}

function parseNumericValue(value: ProjectDatasetCell): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseStataDate(value: ProjectDatasetCell): number | null {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return null;
    const utcDate = Date.UTC(
      value.getUTCFullYear(),
      value.getUTCMonth(),
      value.getUTCDate()
    );
    return Math.floor((utcDate - STATA_EPOCH_MS) / DAY_MS);
  }
  if (typeof value !== "string" || value.trim() === "") return null;

  const dateOnly = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const year = Number(dateOnly[1]);
    const month = Number(dateOnly[2]);
    const day = Number(dateOnly[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return null;
    }
    return Math.floor((parsed.getTime() - STATA_EPOCH_MS) / DAY_MS);
  }

  const timestamp = new Date(value);
  if (!Number.isFinite(timestamp.getTime())) return null;
  const utcDate = Date.UTC(
    timestamp.getUTCFullYear(),
    timestamp.getUTCMonth(),
    timestamp.getUTCDate()
  );
  return Math.floor((utcDate - STATA_EPOCH_MS) / DAY_MS);
}

function parseStataDateTime(value: ProjectDatasetCell): number | null {
  const timestamp =
    value instanceof Date
      ? value.getTime()
      : typeof value === "string" && value.trim()
        ? new Date(value).getTime()
        : Number.NaN;
  return Number.isFinite(timestamp)
    ? timestamp - STATA_EPOCH_MS
    : null;
}

function hasOnlyValidValues(
  values: ProjectDatasetCell[],
  parse: (value: ProjectDatasetCell) => number | null
): boolean {
  return values.every(
    (value) =>
      isBlank(value) ||
      isPreferNotToAnswer(value) ||
      parse(value) !== null
  );
}

function categoryKey(value: string): string {
  return value.trim().toLowerCase();
}

function createCategoryVariable(
  column: ProjectDatasetColumn,
  stataName: string,
  values: ProjectDatasetCell[]
): StataVariable {
  const categories = new Map<string, number>();
  const valueLabels: StataValueLabel[] = [];

  function addCategory(value: string, label: string, aliases: string[] = []) {
    const key = categoryKey(value);
    if (!key || categories.has(key)) return categories.get(key);
    const code = valueLabels.length + 1;
    categories.set(key, code);
    for (const alias of aliases) {
      const aliasKey = categoryKey(alias);
      if (aliasKey && !categories.has(aliasKey)) categories.set(aliasKey, code);
    }
    valueLabels.push({ value: code, label: truncateStataLabel(label || value) });
    return code;
  }

  const question = column.question;
  for (const option of question?.options ?? []) {
    const code = addCategory(option.value, option.text);
    if (code !== undefined) {
      const textKey = categoryKey(option.text);
      if (textKey && !categories.has(textKey)) categories.set(textKey, code);
    }
  }

  if (question?.type === "YES_NO" && valueLabels.length === 0) {
    addCategory("yes", "Yes", ["true", "1"]);
    addCategory("no", "No", ["false", "0"]);
  }

  for (const value of values) {
    if (
      typeof value === "string" &&
      value.trim() !== "" &&
      !isPreferNotToAnswer(value)
    ) {
      addCategory(value, value);
    }
  }

  return {
    name: stataName,
    label: truncateStataLabel(column.label || column.originalName),
    kind: "categorical",
    valueLabels: [
      ...valueLabels,
      { tag: "a", label: "Prefer not to answer" },
    ],
    categories,
  };
}

function createNumericVariable(
  column: ProjectDatasetColumn,
  stataName: string
): StataVariable {
  const valueLabels: StataValueLabel[] = [];
  const question = column.question;
  if (question?.type === "LINEAR_SCALE") {
    if (question.scaleMin !== null && question.scaleMinLabel) {
      valueLabels.push({
        value: question.scaleMin,
        label: truncateStataLabel(question.scaleMinLabel),
      });
    }
    if (
      question.scaleMax !== null &&
      question.scaleMaxLabel &&
      question.scaleMax !== question.scaleMin
    ) {
      valueLabels.push({
        value: question.scaleMax,
        label: truncateStataLabel(question.scaleMaxLabel),
      });
    }
  }

  return {
    name: stataName,
    label: truncateStataLabel(column.label || column.originalName),
    kind: "number",
    valueLabels: [
      ...valueLabels,
      { tag: "a", label: "Prefer not to answer" },
    ],
    format: "%15.0g",
  };
}

function createStataVariable(
  column: ProjectDatasetColumn,
  stataName: string,
  values: ProjectDatasetCell[]
): StataVariable {
  const label = truncateStataLabel(column.label || column.originalName);
  if (column.type === "categorical") {
    return createCategoryVariable(column, stataName, values);
  }
  if (
    column.type === "number" &&
    hasOnlyValidValues(values, parseNumericValue)
  ) {
    return createNumericVariable(column, stataName);
  }
  if (column.type === "date" && hasOnlyValidValues(values, parseStataDate)) {
    return {
      name: stataName,
      label,
      kind: "date",
      valueLabels: [{ tag: "a", label: "Prefer not to answer" }],
      format: "%tdCCYY-NN-DD",
    };
  }
  if (
    column.type === "datetime" &&
    hasOnlyValidValues(values, parseStataDateTime)
  ) {
    return {
      name: stataName,
      label,
      kind: "datetime",
      valueLabels: [],
      format: "%tcCCYY-NN-DD_HH:MM:SS",
    };
  }
  return {
    name: stataName,
    label,
    kind: "string",
    valueLabels: [],
  };
}

function encodeCell(
  value: ProjectDatasetCell,
  variable: StataVariable
): StataCell {
  if (isPreferNotToAnswer(value)) {
    if (variable.kind === "string") return PREFER_NOT_TO_ANSWER;
    return { missingTag: "a" };
  }
  if (isBlank(value)) return null;

  if (variable.kind === "categorical") {
    const rawValue = String(value);
    const code = variable.categories?.get(categoryKey(rawValue));
    if (code === undefined) {
      throw new Error(`Stata category was not prepared for ${variable.name}.`);
    }
    return code;
  }
  if (variable.kind === "number") {
    const number = parseNumericValue(value);
    if (number === null) {
      throw new Error(`Stata numeric value was invalid for ${variable.name}.`);
    }
    return number;
  }
  if (variable.kind === "date") {
    const date = parseStataDate(value);
    if (date === null) {
      throw new Error(`Stata date value was invalid for ${variable.name}.`);
    }
    return date;
  }
  if (variable.kind === "datetime") {
    const timestamp = parseStataDateTime(value);
    if (timestamp === null) {
      throw new Error(`Stata datetime value was invalid for ${variable.name}.`);
    }
    return timestamp;
  }
  return String(value);
}

function assertReadStatSuccess(
  result: number,
  operation: string,
  successCode: number
): void {
  if (result !== successCode) {
    throw new Error(`Could not ${operation} (ReadStat error ${result}).`);
  }
}

async function writeDta(
  variables: StataVariable[],
  rows: StataCell[][],
  fileLabel: string
): Promise<Uint8Array> {
  const statfmt = await import("@irbisadm/statfmt");
  const {
    beginWritingDta,
    ReadStatError,
    ReadStatMeasure,
    ReadStatType,
    Writer,
  } = statfmt;
  const chunks: Uint8Array[] = [];
  const writer = new Writer();
  writer.setDataWriter((chunk) => {
    chunks.push(chunk.slice());
    return chunk.length;
  });
  assertReadStatSuccess(
    writer.setFileFormatVersion(118),
    "set Stata version",
    ReadStatError.OK
  );
  assertReadStatSuccess(
    writer.setFileLabel(truncateStataLabel(fileLabel)),
    "set Stata dataset label",
    ReadStatError.OK
  );
  writer.outputEncoding = "UTF-8";

  const writerVariables = variables.map((variable, index) => {
    const isString =
      variable.kind === "string" &&
      (variable.storageWidth ?? 1) <= MAX_STATA_STRING_WIDTH;
    const type =
      variable.kind === "categorical"
        ? ReadStatType.INT32
        : isString
          ? ReadStatType.STRING
          : variable.kind === "string"
            ? ReadStatType.STRING_REF
            : ReadStatType.DOUBLE;
    const writerVariable = writer.addVariable(
      variable.name,
      type,
      isString ? variable.storageWidth ?? 1 : 0
    );
    writerVariable.setLabel(variable.label);
    if (variable.format) writerVariable.setFormat(variable.format);
    writerVariable.setMeasure(
      variable.kind === "categorical"
        ? ReadStatMeasure.NOMINAL
        : variable.kind === "string"
          ? ReadStatMeasure.UNKNOWN
          : ReadStatMeasure.SCALE
    );
    if (variable.valueLabels.length > 0) {
      const labelSet = writer.addLabelSet(
        ReadStatType.DOUBLE,
        `vl_${index + 1}`
      );
      for (const valueLabel of variable.valueLabels) {
        if (valueLabel.tag) {
          labelSet.labelTaggedValue(valueLabel.tag, valueLabel.label);
        } else if (valueLabel.value !== undefined) {
          labelSet.labelDoubleValue(valueLabel.value, valueLabel.label);
        }
      }
      writer.setVariableLabelSet(writerVariable, labelSet);
    }
    return { variable: writerVariable, spec: variable, type };
  });

  assertReadStatSuccess(
    beginWritingDta(writer, null, rows.length),
    "initialize Stata dataset",
    ReadStatError.OK
  );

  for (const row of rows) {
    assertReadStatSuccess(
      writer.beginRow(),
      "begin a Stata observation",
      ReadStatError.OK
    );
    for (const [index, cell] of row.entries()) {
      const { variable, spec, type } = writerVariables[index];
      if (cell === null) {
        assertReadStatSuccess(
          writer.insertMissingValue(variable),
          "write a Stata missing value",
          ReadStatError.OK
        );
      } else if (typeof cell === "object") {
        assertReadStatSuccess(
          writer.insertTaggedMissingValue(variable, cell.missingTag),
          "write a Stata tagged missing value",
          ReadStatError.OK
        );
      } else if (typeof cell === "number") {
        if (type === ReadStatType.INT32) {
          assertReadStatSuccess(
            writer.insertInt32Value(variable, cell),
            "write a Stata categorical value",
            ReadStatError.OK
          );
        } else if (type === ReadStatType.DOUBLE) {
          assertReadStatSuccess(
            writer.insertDoubleValue(variable, cell),
            "write a Stata numeric value",
            ReadStatError.OK
          );
        } else {
          throw new Error(`Unsupported numeric Stata variable for ${spec.name}.`);
        }
      } else if (type === ReadStatType.STRING) {
        assertReadStatSuccess(
          writer.insertStringValue(variable, cell),
          "write a Stata string value",
          ReadStatError.OK
        );
      } else if (type === ReadStatType.STRING_REF) {
        assertReadStatSuccess(
          writer.insertStringRef(variable, writer.addStringRef(cell)),
          "write a long Stata string value",
          ReadStatError.OK
        );
      } else {
        throw new Error(`Unsupported Stata variable type for ${spec.name}.`);
      }
    }
    assertReadStatSuccess(
      writer.endRow(),
      "finish a Stata observation",
      ReadStatError.OK
    );
  }
  assertReadStatSuccess(
    writer.endWriting(),
    "finish the Stata dataset",
    ReadStatError.OK
  );

  const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }
  return output;
}

function quoteCsv(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function makeVariableMapCsv(entries: StataVariableMapEntry[]): string {
  return [
    "original_column_name,stata_variable_name",
    ...entries.map(
      ({ originalName, stataName }) =>
        `${quoteCsv(originalName)},${quoteCsv(stataName)}`
    ),
  ].join("\r\n");
}

export function generateStataDoFile(): string {
  return [
    "* Starter analysis script for Tinat Research Ecosystem",
    "version 18",
    "clear all",
    "set more off",
    "capture log close _all",
    'log using "analysis_log.smcl", replace',
    'use "dataset.dta", clear',
    "",
    "* Initial data checks",
    "describe",
    "codebook, compact",
    "misstable summarize",
    "",
    "* Data cleaning",
    "* Add documented cleaning and recoding steps below.",
    "",
    "* Descriptive tables",
    "* Add summary statistics and tables below.",
    "",
    "* Exporting outputs",
    '* Example: esttab using "descriptive_tables.csv", replace',
    '* Example: putexcel set "descriptive_tables.xlsx", replace',
    "",
    "log close",
    "",
  ].join("\n");
}

export async function buildStataArtifacts(dataset: ProjectDataset): Promise<{
  dataset: Uint8Array;
  analysisDo: string;
  variableMapCsv: string;
}> {
  const mapping = sanitizeStataVariableNames(
    dataset.columns.map((column) => column.originalName)
  );
  const columnValues = dataset.columns.map((_, columnIndex) =>
    dataset.rows.map((row) => row[columnIndex] ?? null)
  );
  const variables = dataset.columns.map((column, index) => {
    const variable = createStataVariable(
      column,
      mapping[index].stataName,
      columnValues[index]
    );
    if (variable.kind === "string") {
      const maxWidth = columnValues[index].reduce<number>((max, value) => {
        if (value === null || value === undefined) return max;
        const text = isPreferNotToAnswer(value)
          ? PREFER_NOT_TO_ANSWER
          : String(value);
        return Math.max(max, Buffer.byteLength(text, "utf8"));
      }, 0);
      variable.storageWidth =
        maxWidth > MAX_STATA_STRING_WIDTH
          ? maxWidth
          : Math.max(1, maxWidth);
    }
    return variable;
  });
  const rows = dataset.rows.map((row) =>
    variables.map((variable, index) => encodeCell(row[index] ?? null, variable))
  );

  return {
    dataset: await writeDta(variables, rows, dataset.project.title),
    analysisDo: generateStataDoFile(),
    variableMapCsv: makeVariableMapCsv(mapping),
  };
}

export function createStataDirectToken(
  projectId: string,
  secret: string,
  now = Date.now()
): string {
  const payload: StataDirectTokenPayload = {
    projectId,
    scope: STATA_DIRECT_SCOPE,
    expiresAt: now + STATA_DIRECT_TOKEN_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString(
    "base64url"
  );
  const signature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("base64url");
  return `${encodedPayload}.${signature}`;
}

export function validateStataDirectToken(
  token: string,
  projectId: string,
  secret: string,
  now = Date.now()
): boolean {
  if (token.length > 2048) return false;
  const [encodedPayload, providedSignature, ...extraParts] = token.split(".");
  if (!encodedPayload || !providedSignature || extraParts.length > 0) {
    return false;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(encodedPayload)
    .digest();
  const signature = Buffer.from(providedSignature, "base64url");
  if (
    signature.length !== expectedSignature.length ||
    !timingSafeEqual(signature, expectedSignature)
  ) {
    return false;
  }

  try {
    const payload: unknown = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    );
    return (
      isRecord(payload) &&
      Object.keys(payload).length === 3 &&
      payload.projectId === projectId &&
      payload.scope === STATA_DIRECT_SCOPE &&
      typeof payload.expiresAt === "number" &&
      Number.isFinite(payload.expiresAt) &&
      payload.expiresAt > now
    );
  } catch {
    return false;
  }
}
