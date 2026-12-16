import archiver from "archiver";
import { spawn } from "node:child_process";
import { join } from "node:path";
import type { ResearchDataset, ProjectDatasetCell } from "@/lib/projects/projectDatasetExport";

const PREFER_NOT_TO_ANSWER = new Set([
  "PREFER_NOT_TO_ANSWER",
  "__PREFER_NOT_TO_ANSWER__",
]);
const MAX_RDS_SIZE = 128 * 1024 * 1024;
const R_RESERVED_WORDS = new Set([
  "if",
  "else",
  "repeat",
  "while",
  "function",
  "for",
  "in",
  "next",
  "break",
  "TRUE",
  "FALSE",
  "NULL",
  "Inf",
  "NaN",
  "NA",
  "NA_integer_",
  "NA_real_",
  "NA_complex_",
  "NA_character_",
  "...",
]);

export interface RVariableMapEntry {
  originalName: string;
  rName: string;
}

export interface RExportLevel {
  values: string[];
  label: string;
}

export interface RExportColumn {
  name: string;
  label: string;
  kind: "string" | "number" | "date" | "datetime" | "categorical";
  isQuestion: boolean;
  ordered: boolean;
  levels: RExportLevel[];
}

export interface RExportArtifacts {
  dataset: Buffer;
  analysisQmd: string;
  variableMapCsv: string;
}

interface RdsPayload {
  columns: RExportColumn[];
  rows: Array<Array<string | number | null>>;
}

export class RExportError extends Error {
  constructor(
    message: string,
    readonly statusCode: number
  ) {
    super(message);
    this.name = "RExportError";
  }
}

function isPreferNotToAnswer(value: ProjectDatasetCell): boolean {
  return typeof value === "string" && PREFER_NOT_TO_ANSWER.has(value);
}

function normalizeCell(value: ProjectDatasetCell): string | number | null {
  if (value === null || value === "" || isPreferNotToAnswer(value)) return null;
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) {
      throw new Error("Dataset contains an invalid date.");
    }
    return value.toISOString();
  }
  return value;
}

export function sanitizeRVariableNames(originalNames: string[]): RVariableMapEntry[] {
  const usedNames = new Set<string>();

  return originalNames.map((originalName) => {
    let baseName = originalName
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .replace(/[^A-Za-z0-9._]/g, ".");
    if (!baseName) baseName = "X";
    if (!/^[A-Za-z.]/.test(baseName) || /^\.[0-9]/.test(baseName)) {
      baseName = `X${baseName}`;
    }
    if (
      R_RESERVED_WORDS.has(baseName) ||
      /^\.\.[0-9]+$/.test(baseName)
    ) {
      baseName = `${baseName}.`;
    }

    let rName = baseName;
    let suffix = 1;
    while (usedNames.has(rName)) {
      rName = `${baseName}.${suffix}`;
      suffix += 1;
    }
    usedNames.add(rName);
    return { originalName, rName };
  });
}

function uniqueFactorLabel(label: string, used: Set<string>): string {
  const base = label || "Unknown";
  let result = base;
  let suffix = 2;
  while (used.has(result)) {
    result = `${base} (${suffix})`;
    suffix += 1;
  }
  used.add(result);
  return result;
}

function createCategoricalLevels(
  column: ResearchDataset["columns"][number],
  values: ProjectDatasetCell[]
): { levels: RExportLevel[]; ordered: boolean } {
  const levels: RExportLevel[] = [];
  const byValue = new Map<string, string>();
  const usedLabels = new Set<string>();
  const question = column.question;
  const ordered = question?.type === "LINEAR_SCALE";

  function addLevel(value: string, label: string, aliases: string[] = []) {
    if (byValue.has(value)) return;
    const levelLabel = uniqueFactorLabel(label, usedLabels);
    levels.push({ values: [value], label: levelLabel });
    byValue.set(value, levelLabel);
    for (const alias of aliases) {
      if (!byValue.has(alias)) {
        byValue.set(alias, levelLabel);
        levels[levels.length - 1].values.push(alias);
      }
    }
  }

  if (ordered) {
    const minimum = question.scaleMin;
    const maximum = question.scaleMax;
    const observed = values
      .filter((value): value is string | number => value !== null && !isPreferNotToAnswer(value))
      .map(Number)
      .filter(Number.isFinite);
    const scaleValues: number[] = [];

    if (
      minimum !== null &&
      maximum !== null &&
      Number.isInteger(minimum) &&
      Number.isInteger(maximum) &&
      maximum >= minimum &&
      maximum - minimum <= 500
    ) {
      for (let value = minimum; value <= maximum; value += 1) {
        scaleValues.push(value);
      }
    } else {
      scaleValues.push(...observed);
      if (minimum !== null) scaleValues.push(minimum);
      if (maximum !== null) scaleValues.push(maximum);
    }

    for (const value of [...new Set(scaleValues)].sort((a, b) => a - b)) {
      const rawValue = String(value);
      const label =
        value === minimum && question.scaleMinLabel
          ? question.scaleMinLabel
          : value === maximum && question.scaleMaxLabel
            ? question.scaleMaxLabel
            : rawValue;
      addLevel(rawValue, label);
    }
  } else {
    for (const option of question?.options ?? []) {
      if (option.value) {
        addLevel(option.value, option.text || option.value, [option.text]);
      }
    }
  }

  for (const value of values) {
    if (value === null || isPreferNotToAnswer(value)) continue;
    const rawValue = String(value);
    if (!byValue.has(rawValue)) addLevel(rawValue, rawValue);
  }

  return { levels, ordered };
}

function prepareColumns(
  dataset: ResearchDataset,
  mapping: RVariableMapEntry[]
): RExportColumn[] {
  return dataset.columns.map((column, index) => {
    const label = column.label || column.originalName;
    if (column.type === "categorical" || column.question?.type === "LINEAR_SCALE") {
      const { levels, ordered } = createCategoricalLevels(
        column,
        dataset.rows.map((row) => row[index] ?? null)
      );
      return {
        name: mapping[index].rName,
        label,
        kind: "categorical",
        isQuestion: Boolean(column.question),
        ordered,
        levels,
      };
    }
    return {
      name: mapping[index].rName,
      label,
      kind: column.type,
      isQuestion: Boolean(column.question),
      ordered: false,
      levels: [],
    };
  });
}

function prepareRows(
  dataset: ResearchDataset,
  columns: RExportColumn[]
): RdsPayload["rows"] {
  return dataset.rows.map((row) =>
    columns.map((column, index) => {
      const value = normalizeCell(row[index] ?? null);
      if (value === null) return null;
      if (column.kind === "categorical") return String(value);
      if (column.kind === "number") {
        const numeric = typeof value === "number" ? value : Number(value);
        if (!Number.isFinite(numeric)) {
          throw new Error(`Dataset contains a non-numeric value in ${column.name}.`);
        }
        return numeric;
      }
      if (column.kind === "date" && typeof value === "string") {
        return value.slice(0, 10);
      }
      return value;
    })
  );
}

function csvCell(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function makeVariableMapCsv(mapping: RVariableMapEntry[]): string {
  return [
    "original_column_name,r_variable_name",
    ...mapping.map(({ originalName, rName }) =>
      [originalName, rName].map(csvCell).join(",")
    ),
  ].join("\r\n");
}

function renderQmd(columns: RExportColumn[]): string {
  const categorical = columns.find((column) => column.kind === "categorical");
  const numeric = columns.find(
    (column) => column.kind === "number" && column.isQuestion
  );
  const categoricalName = categorical ? JSON.stringify(categorical.name) : "NULL";
  const numericName = numeric ? JSON.stringify(numeric.name) : "NULL";

  return `---
title: "Tinat Research Dataset Analysis"
format:
  html:
    toc: true
    code-fold: true
    theme: cosmo
  pdf:
    toc: true
  docx: default
execute:
  echo: true
  warning: false
---

\`\`\`{r setup}
# If needed, install packages with:
# install.packages(c("tidyverse", "gtsummary", "scales", "patchwork"))
library(tidyverse)
library(gtsummary)
library(scales)
library(patchwork)

column_label <- function(data, name) {
  label <- attr(data[[name]], "label", exact = TRUE)
  if (is.null(label) || is.na(label) || !nzchar(label)) name else label
}
\`\`\`

## Load and inspect the data

\`\`\`{r data}
df <- readRDS("dataset.rds")
glimpse(df)
\`\`\`

## Missing data

\`\`\`{r missing-data}
missing_summary <- tibble(
  variable = names(df),
  missing_n = map_int(df, ~ sum(is.na(.x))),
  missing_percent = map_dbl(df, ~ mean(is.na(.x)) * 100)
)
missing_summary
\`\`\`

## Descriptive summary

\`\`\`{r summary}
gtsummary::tbl_summary(df)
\`\`\`

## Publication-ready figure

\`\`\`{r figure, fig-width=8, fig-height=5}
categorical_column <- ${categoricalName}
numeric_column <- ${numericName}

if (!is.null(categorical_column) && !is.null(numeric_column)) {
  figure_1 <- ggplot(
    df,
    aes(x = .data[[categorical_column]], y = .data[[numeric_column]])
  ) +
    geom_boxplot(fill = "#3568A8", color = "#18324F", alpha = 0.85) +
    scale_y_continuous(labels = scales::label_number()) +
    labs(
      x = column_label(df, categorical_column),
      y = column_label(df, numeric_column)
    ) +
    theme_minimal(base_size = 12)
} else if (!is.null(categorical_column)) {
  figure_1 <- ggplot(df, aes(x = .data[[categorical_column]])) +
    geom_bar(fill = "#3568A8", width = 0.72) +
    labs(x = column_label(df, categorical_column), y = "Number of responses") +
    theme_minimal(base_size = 12)
} else if (!is.null(numeric_column)) {
  figure_1 <- ggplot(df, aes(x = .data[[numeric_column]])) +
    geom_histogram(bins = 30, fill = "#3568A8", color = "white") +
    scale_x_continuous(labels = scales::label_number()) +
    labs(x = column_label(df, numeric_column), y = "Number of responses") +
    theme_minimal(base_size = 12)
} else {
  figure_1 <- ggplot() +
    annotate("text", x = 0, y = 0, label = "No categorical or numeric variables to plot") +
    theme_void()
}

figure_1 <- figure_1 + patchwork::plot_annotation(title = "Study findings")
dir.create("figures", showWarnings = FALSE, recursive = TRUE)
ggsave("figures/figure_1.png", figure_1, width = 8, height = 5, dpi = 300)
figure_1
\`\`\`
`;
}

function writeRds(payload: RdsPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const python = process.env.R_EXPORT_PYTHON ||
      (process.platform === "win32" ? "python" : "python3");
    const helperPath = join(process.cwd(), "scripts", "write_rds.py");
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
      if (outputSize > MAX_RDS_SIZE) {
        child.kill();
        if (!settled) {
          settled = true;
          reject(new RExportError("The generated R dataset exceeds the export size limit.", 413));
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
      const missingInterpreter =
        "code" in error && error.code === "ENOENT";
      reject(
        new RExportError(
          "R export requires Python 3 and the dependencies in requirements-r-export.txt.",
          missingInterpreter ? 503 : 500
        )
      );
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      if (code !== 0) {
        const missingDependency =
          /No module named ['"](?:rdata|numpy|pandas)['"]/.test(stderr);
        reject(
          new RExportError(
            missingDependency
              ? "R export is not configured. Install requirements-r-export.txt in the server Python environment."
              : "Could not create the native R dataset.",
            missingDependency ? 503 : 500
          )
        );
        return;
      }
      const dataset = Buffer.concat(chunks);
      if (dataset.length < 2 || dataset[0] !== 0x58 || dataset[1] !== 0x0a) {
        reject(new RExportError("The R dataset writer returned an invalid RDS file.", 500));
        return;
      }
      resolve(dataset);
    });
    child.stdin.on("error", () => {
      // The process close handler reports the serialization failure.
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

export async function buildRExportArtifacts(
  dataset: ResearchDataset
): Promise<RExportArtifacts> {
  const mapping = sanitizeRVariableNames(
    dataset.columns.map((column) => column.originalName)
  );
  const columns = prepareColumns(dataset, mapping);
  const payload: RdsPayload = {
    columns,
    rows: prepareRows(dataset, columns),
  };

  return {
    dataset: await writeRds(payload),
    analysisQmd: renderQmd(columns),
    variableMapCsv: makeVariableMapCsv(mapping),
  };
}

export function createRExportArchive(artifacts: RExportArtifacts) {
  const archive = archiver("zip", { zlib: { level: 9 } });
  archive.on("error", (error) => {
    console.error("R dataset ZIP export stream failed:", error.message);
  });
  archive.append(artifacts.dataset, { name: "dataset.rds" });
  archive.append(artifacts.analysisQmd, { name: "analysis.qmd" });
  archive.append(artifacts.variableMapCsv, { name: "variable_map.csv" });
  archive.append("", { name: "figures/.gitkeep" });
  return archive;
}
