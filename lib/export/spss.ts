import { spawn } from "node:child_process";
import { join } from "node:path";
import type {
  ProjectDatasetCell,
  ResearchDataset,
} from "@/lib/projects/projectDatasetExport";

const MAX_SAV_SIZE = 128 * 1024 * 1024;
const PREFER_NOT_TO_ANSWER = new Set([
  "PREFER_NOT_TO_ANSWER",
  "__PREFER_NOT_TO_ANSWER__",
]);
const SPSS_RESERVED_NAMES = new Set([
  "ALL",
  "AND",
  "BY",
  "EQ",
  "GE",
  "GT",
  "LE",
  "LT",
  "NE",
  "NOT",
  "OR",
  "TO",
  "WITH",
]);

interface SpssLevel {
  rawValue: string;
  code: number;
  label: string;
}

interface SpssColumn {
  name: string;
  label: string;
  type: "string" | "number" | "date" | "datetime" | "categorical";
  levels: SpssLevel[];
}

export interface SpssExportPayload {
  columns: SpssColumn[];
  rows: Array<Array<string | number | null>>;
}

export class SpssExportError extends Error {
  constructor(
    message: string,
    readonly statusCode: number
  ) {
    super(message);
    this.name = "SpssExportError";
  }
}

export function sanitizeSpssVariableNames(originalNames: string[]): string[] {
  const usedNames = new Set<string>();
  return originalNames.map((originalName) => {
    let baseName = originalName
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9_@#$]/g, "_")
      .replace(/_+/g, "_");
    if (!baseName || !/^[A-Za-z@#$]/.test(baseName)) {
      baseName = `v_${baseName || "var"}`;
    }
    if (SPSS_RESERVED_NAMES.has(baseName.toUpperCase())) {
      baseName = `v_${baseName}`;
    }
    baseName = Array.from(baseName).slice(0, 64).join("");

    let name = baseName;
    let suffix = 2;
    while (usedNames.has(name.toUpperCase())) {
      const suffixText = `_${suffix}`;
      name = `${Array.from(baseName).slice(0, 64 - suffixText.length).join("")}${suffixText}`;
      suffix += 1;
    }
    usedNames.add(name.toUpperCase());
    return name;
  });
}

function isMissing(value: ProjectDatasetCell): boolean {
  return (
    value === null ||
    value === "" ||
    (typeof value === "string" && PREFER_NOT_TO_ANSWER.has(value.trim()))
  );
}

function normalizeValue(value: ProjectDatasetCell): string | number | null {
  if (isMissing(value)) return null;
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) {
      throw new Error("Dataset contains an invalid date.");
    }
    return value.toISOString();
  }
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  return value;
}

function createSpssLevels(
  dataset: ResearchDataset,
  columnIndex: number
): SpssLevel[] {
  const column = dataset.columns[columnIndex];
  const observed = new Set(
    dataset.rows
      .map((row) => normalizeValue(row[columnIndex] ?? null))
      .filter((value): value is string | number => value !== null)
      .map(String)
  );
  const labelsByValue = new Map<string, string>();
  for (const option of column.question?.options || []) {
    labelsByValue.set(option.value, option.text || option.value);
    labelsByValue.set(option.text, option.text || option.value);
  }
  const orderedValues = [
    ...(column.question?.options || []).flatMap((option) => [
      option.value,
      option.text,
    ]),
    ...observed,
  ];
  const uniqueObserved = [...new Set(orderedValues)].filter((value) =>
    observed.has(value)
  );
  return uniqueObserved.map((rawValue, index) => ({
    rawValue,
    code: index + 1,
    label: labelsByValue.get(rawValue) || rawValue,
  }));
}

export function buildSpssExportPayload(
  dataset: ResearchDataset
): SpssExportPayload {
  const names = sanitizeSpssVariableNames(
    dataset.columns.map((column) => column.originalName)
  );
  const columns = dataset.columns.map((column, index) => ({
    name: names[index],
    label: Array.from(column.label || column.originalName).slice(0, 256).join(""),
    type: column.type,
    levels:
      column.type === "categorical" ? createSpssLevels(dataset, index) : [],
  }));
  const codeMaps = columns.map(
    (column) =>
      new Map(column.levels.map((level) => [level.rawValue, level.code]))
  );

  const rows = dataset.rows.map((row) =>
    columns.map((column, index) => {
      const value = normalizeValue(row[index] ?? null);
      if (value === null) return null;
      if (column.type === "categorical") {
        const code = codeMaps[index].get(String(value));
        if (code === undefined) {
          throw new Error(`Could not map an SPSS category in ${column.name}.`);
        }
        return code;
      }
      if (column.type === "number") {
        const numeric = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(numeric)) {
          throw new Error(`Dataset contains a non-numeric value in ${column.name}.`);
        }
        return numeric;
      }
      return String(value);
    })
  );
  return { columns, rows };
}

function writeSpss(payload: SpssExportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const python =
      process.env.R_EXPORT_PYTHON ||
      (process.platform === "win32" ? "python" : "python3");
    const helperPath = join(process.cwd(), "scripts", "write_spss.py");
    const child = spawn(/*turbopackIgnore: true*/ python, [helperPath], {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const chunks: Buffer[] = [];
    let outputSize = 0;
    let stderr = "";
    let settled = false;

    child.stdout.on("data", (chunk: Buffer) => {
      outputSize += chunk.length;
      if (outputSize > MAX_SAV_SIZE) {
        child.kill();
        if (!settled) {
          settled = true;
          reject(new SpssExportError("The generated SPSS dataset exceeds the export size limit.", 413));
        }
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      const missingInterpreter = "code" in error && error.code === "ENOENT";
      reject(
        new SpssExportError(
          missingInterpreter
            ? "SPSS export requires Python 3 and the dependencies in requirements-r-export.txt."
            : "Could not start the SPSS dataset writer.",
          missingInterpreter ? 503 : 500
        )
      );
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      if (code !== 0) {
        const missingDependency = /No module named ['"](?:pyreadstat|pandas)['"]/.test(stderr);
        reject(
          new SpssExportError(
            missingDependency
              ? "SPSS export is not configured. Install pyreadstat and pandas in the server Python environment."
              : "Could not create the native SPSS dataset.",
            missingDependency ? 503 : 500
          )
        );
        return;
      }

      const output = Buffer.concat(chunks);
      if (output.length < 4 || output.toString("ascii", 0, 4) !== "$FL2") {
        reject(new SpssExportError("The SPSS dataset writer returned an invalid SAV file.", 500));
        return;
      }
      resolve(output);
    });
    child.stdin.on("error", () => {
      // The process close handler reports serialization failures.
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

export async function buildSpssExport(dataset: ResearchDataset): Promise<Buffer> {
  return writeSpss(buildSpssExportPayload(dataset));
}
