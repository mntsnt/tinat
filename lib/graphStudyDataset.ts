export interface StudyCsvPreview {
  headers: string[];
  rows: string[][];
  rowCount: number;
  numericColumns: string[];
  categoricalColumns: string[];
}

export type GraphTemplateKind =
  | "auto"
  | "line"
  | "bar"
  | "grouped_bar"
  | "hist"
  | "box"
  | "violin"
  | "ci_errorbar"
  | "forest"
  | "bland_altman"
  | "scatter"
  | "pie"
  | "heatmap"
  | "area";

export interface GraphColumnMapping {
  xCol?: string;
  yCol?: string;
  groupCol?: string;
}

export interface GraphTypeOption {
  id: Exclude<GraphTemplateKind, "auto">;
  label: string;
  description: string;
}

export const GRAPH_TYPE_OPTIONS: GraphTypeOption[] = [
  { id: "bar", label: "Bar", description: "Compare categories or group means" },
  { id: "grouped_bar", label: "Grouped Bar", description: "Cross-tabulate or compare sub-groups" },
  { id: "line", label: "Line", description: "Track trends across ordered intervals" },
  { id: "area", label: "Area", description: "Visualize cumulative or filled trends" },
  { id: "hist", label: "Histogram", description: "Inspect numeric score distributions" },
  { id: "box", label: "Box Plot", description: "Compare medians, quartiles & outliers" },
  { id: "scatter", label: "Scatter", description: "Explore correlation between two metrics" },
  { id: "pie", label: "Donut", description: "Show percentage share across categories" },
  { id: "heatmap", label: "Heatmap", description: "Correlations or 2-way category matrix" },
];

export const MEDICAL_FIGURE_OPTIONS: GraphTypeOption[] = [
  { id: "ci_errorbar", label: "Mean ± 95% CI", description: "Subgroup means with 95% confidence intervals" },
  { id: "violin", label: "Violin Plot", description: "Density distribution with median and IQR" },
  { id: "forest", label: "Forest Plot", description: "Effect sizes or subgroup estimates with 95% CI" },
  { id: "bland_altman", label: "Bland–Altman", description: "Method agreement: difference vs mean (±1.96 SD)" },
];

export const ALL_GRAPH_TYPE_OPTIONS: GraphTypeOption[] = [
  ...GRAPH_TYPE_OPTIONS,
  ...MEDICAL_FIGURE_OPTIONS,
];

const METADATA_COLUMNS = new Set(["Respondent Code", "Submitted At", "Submission Timestamp"]);
const INDEX_LIKE_COLUMN_PATTERN = /^(id|index|row|week|day|month|year|step|order|time)$/i;
const TINAT_COLORS_PY = `["#059669", "#0d9488", "#0284c7", "#d97706", "#475569", "#7c3aed", "#db2777"]`;

/**
 * Strips leading codebook comment lines (`# ...`) emitted by /api/studies/[id]/export
 * so pandas.read_csv("/dataset.csv") receives the CSV header on line 1.
 */
export function stripCodebookComments(csvText: string): string {
  const lines = csvText.replace(/^\uFEFF/, "").split(/\r?\n/);
  let startIndex = 0;
  while (startIndex < lines.length) {
    const trimmed = lines[startIndex].trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      startIndex += 1;
      continue;
    }
    break;
  }
  return lines.slice(startIndex).join("\n").trim();
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

/**
 * Summarizes columns from clean CSV text and identifies numeric vs categorical plot candidates.
 */
export function parseCsvPreview(cleanCsvText: string): StudyCsvPreview {
  const lines = cleanCsvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [], rowCount: 0, numericColumns: [], categoricalColumns: [] };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim()).filter(Boolean);
  const dataLines = lines.slice(1);
  const parsedRows = dataLines.map(parseCsvLine);

  const numericColumns: string[] = [];
  const categoricalColumns: string[] = [];

  headers.forEach((header, colIndex) => {
    if (METADATA_COLUMNS.has(header) || header.includes("[FREE_TEXT_NEEDS_REVIEW]")) {
      return;
    }

    const values = parsedRows
      .map((row) => (row[colIndex] ?? "").trim())
      .filter((v) => v.length > 0 && !v.startsWith("<5 (Suppressed"));

    if (values.length === 0) return;

    const numericValues = values.filter((v) => Number.isFinite(Number(v)));
    if (numericValues.length / values.length >= 0.8) {
      numericColumns.push(header);
    } else {
      const uniqueCount = new Set(values).size;
      if (uniqueCount <= 25) {
        categoricalColumns.push(header);
      }
    }
  });

  return {
    headers,
    rows: parsedRows.slice(0, 100),
    rowCount: parsedRows.length,
    numericColumns,
    categoricalColumns,
  };
}

/**
 * Parses all headers and rows from clean CSV text without truncation.
 */
export function parseCsvTable(cleanCsvText: string): {
  headers: string[];
  rows: string[][];
} {
  const lines = cleanCsvText.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]).map((h) => h.trim()).filter(Boolean);
  const rows = lines.slice(1).map(parseCsvLine);
  return { headers, rows };
}

function escapeCsvCell(value: string): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a clean CSV subset containing only the selected columns and 0-based row indices.
 */
export function buildFilteredCsv(
  cleanCsvText: string,
  selectedHeaders: string[],
  selectedRowIndices: number[]
): string {
  const { headers, rows } = parseCsvTable(cleanCsvText);
  if (headers.length === 0) return "";

  const headerIndexMap = new Map(headers.map((h, idx) => [h, idx]));
  const colIndices = selectedHeaders
    .map((h) => headerIndexMap.get(h))
    .filter((idx): idx is number => idx !== undefined);

  if (colIndices.length === 0) return "";

  const validRowSet = new Set(
    selectedRowIndices.filter((idx) => idx >= 0 && idx < rows.length)
  );
  const outLines: string[] = [
    colIndices.map((idx) => escapeCsvCell(headers[idx])).join(","),
  ];

  rows.forEach((row, rowIdx) => {
    if (!validRowSet.has(rowIdx)) return;
    outLines.push(colIndices.map((idx) => escapeCsvCell(row[idx] ?? "")).join(","));
  });

  return outLines.join("\n");
}

export interface GraphStudyRecodeRule {
  id: string;
  name: string;
  kind: "numeric_bins" | "category_map" | "composite_score";
  sourceQuestionId?: string;
  bins?: Array<{ label: string; min: number | null; max: number | null }>;
  mapping?: Record<string, string>;
  fallbackLabel?: string;
  sourceQuestionIds?: string[];
  method?: "sum" | "mean";
  reverseQuestionIds?: string[];
  reverseRanges?: Record<string, { min: number; max: number }>;
}

/**
 * Appends derived operationalized variables to a clean de-identified study CSV string.
 */
export function appendOperationalizedCsvColumns(
  cleanCsvText: string,
  studyQuestions: Array<{ id: string; text: string; scaleMin?: number | null; scaleMax?: number | null }>,
  recodes: GraphStudyRecodeRule[]
): string {
  if (recodes.length === 0) return cleanCsvText;
  const { headers, rows } = parseCsvTable(cleanCsvText);
  if (headers.length === 0) return cleanCsvText;

  // Export CSV columns start with Respondent Code, Submission Timestamp, then ordered study questions
  const questionColById = new Map<string, number>();
  studyQuestions.forEach((question, qIndex) => {
    const exactMatch = headers.findIndex(
      (h, idx) => idx >= 2 && (h === question.text || h.startsWith(`${question.text} [`))
    );
    if (exactMatch >= 0) {
      questionColById.set(question.id, exactMatch);
    } else if (2 + qIndex < headers.length) {
      questionColById.set(question.id, 2 + qIndex);
    }
  });
  const questionById = new Map(studyQuestions.map((q) => [q.id, q]));

  const derivedColumns = recodes
    .map((rule) => {
      const title = rule.name.trim();
      if (!title || headers.includes(title)) return null;
      return { rule, title };
    })
    .filter((item): item is { rule: GraphStudyRecodeRule; title: string } => Boolean(item));

  if (derivedColumns.length === 0) return cleanCsvText;

  const outHeaders = [
    ...headers,
    ...derivedColumns.map((item) => item.title),
  ];

  const outLines: string[] = [outHeaders.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    const derivedCells = derivedColumns.map(({ rule }) => {
      if (rule.kind === "numeric_bins" && rule.sourceQuestionId && rule.bins) {
        const colIdx = questionColById.get(rule.sourceQuestionId);
        const raw = colIdx !== undefined ? (row[colIdx] ?? "").trim() : "";
        const num = raw ? Number(raw) : Number.NaN;
        if (!Number.isFinite(num)) return "";
        const matched = rule.bins.find((bin) => {
          const aboveMin = bin.min === null || num >= bin.min;
          const belowMax = bin.max === null || num < bin.max;
          return aboveMin && belowMax;
        });
        return matched ? matched.label : "";
      }

      if (rule.kind === "category_map" && rule.sourceQuestionId && rule.mapping) {
        const colIdx = questionColById.get(rule.sourceQuestionId);
        const raw = colIdx !== undefined ? (row[colIdx] ?? "").trim() : "";
        if (!raw || raw.startsWith("<5 (Suppressed")) return "";
        return rule.mapping[raw] || rule.fallbackLabel || "";
      }

      if (rule.kind === "composite_score" && rule.sourceQuestionIds?.length) {
        const values = rule.sourceQuestionIds.map((qId) => {
          const colIdx = questionColById.get(qId);
          const raw = colIdx !== undefined ? (row[colIdx] ?? "").trim() : "";
          const num = raw ? Number(raw) : Number.NaN;
          if (!Number.isFinite(num)) return null;
          if (!rule.reverseQuestionIds?.includes(qId)) return num;
          const range = rule.reverseRanges?.[qId];
          const srcQ = questionById.get(qId);
          const min = range?.min ?? srcQ?.scaleMin ?? 1;
          const max = range?.max ?? srcQ?.scaleMax ?? 5;
          return min + max - num;
        });
        if (!values.every((v): v is number => v !== null)) return "";
        const total = values.reduce((acc, v) => acc + v, 0);
        const result = rule.method === "mean" ? total / values.length : total;
        return Number.isInteger(result) ? String(result) : result.toFixed(2);
      }

      return "";
    });

    const paddedRow = headers.map((_, idx) => row[idx] ?? "");
    outLines.push([...paddedRow, ...derivedCells].map(escapeCsvCell).join(","));
  }

  return outLines.join("\n");
}

function pickMeasurementNumeric(preview: StudyCsvPreview): string | undefined {
  const nonIndex = preview.numericColumns.find((col) => !INDEX_LIKE_COLUMN_PATTERN.test(col));
  return nonIndex || preview.numericColumns[0];
}

function pickOrderNumeric(preview: StudyCsvPreview): string | undefined {
  const indexLike = preview.numericColumns.find((col) => INDEX_LIKE_COLUMN_PATTERN.test(col));
  return indexLike || preview.numericColumns[0];
}

function pickFallbackColumn(preview: StudyCsvPreview, exclude?: string): string | undefined {
  return (
    preview.headers.find((h) => h !== exclude && !METADATA_COLUMNS.has(h)) ||
    preview.headers.find((h) => h !== exclude) ||
    preview.headers[0]
  );
}

/**
 * Recommends the most natural default chart type for a loaded dataset.
 */
export function recommendTemplateForStudy(preview: StudyCsvPreview): Exclude<GraphTemplateKind, "auto"> {
  if (preview.rowCount === 0) return "bar";
  if (preview.numericColumns.length >= 2 && preview.categoricalColumns.length >= 1) {
    const hasTimeAxis = preview.numericColumns.some((c) => INDEX_LIKE_COLUMN_PATTERN.test(c));
    return hasTimeAxis ? "line" : "bar";
  }
  if (preview.categoricalColumns.length >= 1 && preview.numericColumns.length >= 1) return "bar";
  if (preview.numericColumns.length >= 1) return "hist";
  return "bar";
}

/**
 * Resolves effective X, Y, and Group columns for the given chart type and dataset.
 */
export function inferDefaultMapping(
  template: GraphTemplateKind,
  preview: StudyCsvPreview
): GraphColumnMapping {
  const resolvedKind = template === "auto" ? recommendTemplateForStudy(preview) : template;
  const cat1 = preview.categoricalColumns[0];
  const cat2 = preview.categoricalColumns[1];
  const measureNum = pickMeasurementNumeric(preview);
  const orderNum = pickOrderNumeric(preview);
  const otherNum = preview.numericColumns.find((c) => c !== measureNum);

  switch (resolvedKind) {
    case "line":
    case "area": {
      const timeFallback = preview.headers.includes("Submitted At")
        ? "Submitted At"
        : preview.headers.includes("Submission Timestamp")
          ? "Submission Timestamp"
          : orderNum;
      const xCol = orderNum && orderNum !== measureNum ? orderNum : cat1 || timeFallback;
      return {
        xCol,
        yCol: measureNum,
        groupCol: cat1 && cat1 !== xCol ? cat1 : undefined,
      };
    }
    case "scatter":
      return {
        xCol: otherNum || preview.numericColumns[0],
        yCol: measureNum || preview.numericColumns[1] || preview.numericColumns[0],
        groupCol: cat1,
      };
    case "hist":
      return {
        xCol: measureNum,
        yCol: undefined,
        groupCol: cat1,
      };
    case "box":
    case "violin":
    case "ci_errorbar":
    case "forest":
      return {
        xCol: cat1,
        yCol: measureNum,
        groupCol: undefined,
      };
    case "bland_altman":
      return {
        xCol: otherNum || preview.numericColumns[0],
        yCol: measureNum || preview.numericColumns[1] || preview.numericColumns[0],
      };
    case "grouped_bar":
      return {
        xCol: cat1 || pickFallbackColumn(preview),
        yCol: measureNum,
        groupCol: cat2,
      };
    case "pie":
      return {
        xCol: cat1 || pickFallbackColumn(preview),
      };
    case "heatmap":
      return {
        xCol: cat1 || orderNum,
        yCol: cat2 || measureNum,
      };
    case "bar":
    default:
      return {
        xCol: cat1 || pickFallbackColumn(preview),
        yCol: measureNum,
        groupCol: cat2,
      };
  }
}

/**
 * Preserves compatible user-selected X / Y / Group columns when switching chart types,
 * falling back to inferDefaultMapping() only for missing or incompatible axes.
 */
export function reconcileMappingForTemplate(
  template: GraphTemplateKind,
  preview: StudyCsvPreview,
  current: GraphColumnMapping
): GraphColumnMapping {
  const resolvedKind = template === "auto" ? recommendTemplateForStudy(preview) : template;
  const defaults = inferDefaultMapping(resolvedKind, preview);
  const hasCol = (col?: string) => Boolean(col && preview.headers.includes(col));
  const isNum = (col?: string) => Boolean(col && preview.numericColumns.includes(col));
  const isCat = (col?: string) => Boolean(col && preview.categoricalColumns.includes(col));

  const validX = hasCol(current.xCol) ? current.xCol : undefined;
  const validY = hasCol(current.yCol) ? current.yCol : undefined;
  const validGroup = hasCol(current.groupCol) ? current.groupCol : undefined;

  let nextX: string | undefined = defaults.xCol;
  let nextY: string | undefined = defaults.yCol;
  let nextGroup: string | undefined = defaults.groupCol;

  switch (resolvedKind) {
    case "scatter":
    case "bland_altman":
      nextY = isNum(validY) ? validY : defaults.yCol;
      nextX = isNum(validX) && validX !== nextY ? validX : defaults.xCol;
      if (nextX === nextY) {
        nextX = preview.numericColumns.find((col) => col !== nextY) || nextX;
      }
      if (nextY === nextX) {
        nextY = preview.numericColumns.find((col) => col !== nextX) || nextY;
      }
      nextGroup =
        resolvedKind === "scatter"
          ? validGroup && validGroup !== nextX && validGroup !== nextY
            ? validGroup
            : undefined
          : undefined;
      break;
    case "hist":
      nextX = isNum(validX) ? validX : isNum(validY) ? validY : defaults.xCol;
      nextY = undefined;
      nextGroup = validGroup && validGroup !== nextX ? validGroup : undefined;
      break;
    case "box":
    case "violin":
    case "ci_errorbar":
    case "forest":
      nextX = isCat(validX) ? validX : defaults.xCol;
      nextY = isNum(validY) ? validY : defaults.yCol;
      nextGroup = validGroup && validGroup !== nextX && validGroup !== nextY ? validGroup : undefined;
      break;
    case "pie":
      nextX = isCat(validX) ? validX : validX && preview.categoricalColumns.length === 0 ? validX : defaults.xCol;
      nextY = undefined;
      nextGroup = undefined;
      break;
    case "grouped_bar":
    case "bar":
      nextX = validX && !METADATA_COLUMNS.has(validX) ? validX : defaults.xCol;
      nextY = isNum(validY) ? validY : defaults.yCol;
      nextGroup = validGroup && validGroup !== nextX && validGroup !== nextY ? validGroup : defaults.groupCol;
      break;
    case "line":
    case "area":
      nextX = validX || defaults.xCol;
      nextY = isNum(validY) ? validY : defaults.yCol;
      nextGroup = validGroup && validGroup !== nextX && validGroup !== nextY ? validGroup : undefined;
      break;
    case "heatmap":
      nextX = validX && !METADATA_COLUMNS.has(validX) ? validX : defaults.xCol;
      nextY = validY && !METADATA_COLUMNS.has(validY) && validY !== nextX ? validY : defaults.yCol;
      nextGroup = undefined;
      break;
  }

  return {
    xCol: nextX,
    yCol: nextY,
    groupCol: nextGroup && nextGroup !== nextX ? nextGroup : undefined,
  };
}

function emptyDatasetScript(studyTitle: string): string {
  const safeTitle = JSON.stringify(studyTitle || "Study Dataset");
  return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
print("Columns:", list(data.columns))
print("Rows:", len(data))

# This study has 0 responses yet; collect responses or add sample rows below to plot.
fig, ax = plt.subplots(figsize=(7, 3.6))
ax.text(0.5, 0.5, f"No responses yet ({len(data.columns)} columns loaded)", ha="center", va="center")
ax.set_axis_off()
ax.set_title(${safeTitle})
fig.tight_layout()
`;
}

function wrapPlotScript(studyTitle: string, body: string): string {
  return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
COLORS = ${TINAT_COLORS_PY}
TITLE = ${JSON.stringify(studyTitle || "Study Visualization")}

${body.trim()}

ax.spines[["top", "right"]].set_visible(False)
fig.tight_layout()
`;
}

function buildBarFallback(col: string, studyTitle: string): string {
  return wrapPlotScript(
    studyTitle,
    `
col = ${JSON.stringify(col)}
counts = data[col].dropna().astype(str).value_counts().head(10)

fig, ax = plt.subplots(figsize=(7.2, 4.2))
counts.plot(kind="barh", ax=ax, color="#059669")
ax.invert_yaxis()
ax.set(title=TITLE, xlabel="Responses", ylabel=col)
`
  );
}

/**
 * Builds a clean pandas + matplotlib script for any supported chart type,
 * adapting cleanly to explicit column mappings or dataset structure.
 */
export function buildTemplateScriptForStudy(
  template: GraphTemplateKind,
  studyTitle: string,
  preview: StudyCsvPreview,
  mapping?: GraphColumnMapping
): string {
  if (preview.rowCount === 0) {
    return emptyDatasetScript(studyTitle);
  }

  const resolvedKind = template === "auto" ? recommendTemplateForStudy(preview) : template;
  const defaults = inferDefaultMapping(resolvedKind, preview);
  const xCol = mapping?.xCol ?? defaults.xCol;
  const yCol = mapping?.yCol ?? defaults.yCol;
  const groupCol = mapping?.groupCol ?? defaults.groupCol;

  const isNumeric = (col?: string) => Boolean(col && preview.numericColumns.includes(col));
  const fallbackCat =
    preview.categoricalColumns[0] || pickFallbackColumn(preview) || preview.headers[0] || "";

  if (resolvedKind === "hist") {
    const targetCol = isNumeric(yCol) ? yCol : isNumeric(xCol) ? xCol : pickMeasurementNumeric(preview);
    if (!targetCol) {
      return buildBarFallback(fallbackCat, studyTitle);
    }
    return wrapPlotScript(
      studyTitle,
      `
col = ${JSON.stringify(targetCol)}
values = pd.to_numeric(data[col], errors="coerce").dropna()

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.hist(values, bins=min(12, max(4, values.nunique())), color="#059669", edgecolor="white", alpha=0.9)
if len(values) > 0:
    mean_val = values.mean()
    ax.axvline(mean_val, color="#0f172a", linestyle="--", linewidth=1.2, label=f"Mean: {mean_val:.2f}")
    ax.legend(frameon=False)
ax.set(title=TITLE, xlabel=col, ylabel="Participants")
`
    );
  }

  if (resolvedKind === "scatter") {
    const xNum = isNumeric(xCol) ? xCol : preview.numericColumns[0];
    const yNum = isNumeric(yCol)
      ? yCol
      : preview.numericColumns.find((c) => c !== xNum) || preview.numericColumns[0];
    if (!xNum || !yNum) {
      return buildBarFallback(fallbackCat, studyTitle);
    }
    if (groupCol && groupCol !== xNum && groupCol !== yNum) {
      return wrapPlotScript(
        studyTitle,
        `
x_col = ${JSON.stringify(xNum)}
y_col = ${JSON.stringify(yNum)}
g_col = ${JSON.stringify(groupCol)}
df = data[[x_col, y_col, g_col]].copy()
df[x_col] = pd.to_numeric(df[x_col], errors="coerce")
df[y_col] = pd.to_numeric(df[y_col], errors="coerce")
df = df.dropna()

fig, ax = plt.subplots(figsize=(7.2, 4.2))
for idx, (grp, sub) in enumerate(df.groupby(g_col)):
    ax.scatter(
        sub[x_col],
        sub[y_col],
        color=COLORS[idx % len(COLORS)],
        alpha=0.85,
        s=55,
        edgecolors="white",
        linewidth=0.6,
        label=str(grp),
    )
ax.legend(frameon=False, title=g_col)
ax.set(title=TITLE, xlabel=x_col, ylabel=y_col)
`
      );
    }
    return wrapPlotScript(
      studyTitle,
      `
x_col = ${JSON.stringify(xNum)}
y_col = ${JSON.stringify(yNum)}
df = data[[x_col, y_col]].apply(pd.to_numeric, errors="coerce").dropna()

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.scatter(df[x_col], df[y_col], color="#059669", alpha=0.85, s=55, edgecolors="white", linewidth=0.6)
ax.set(title=TITLE, xlabel=x_col, ylabel=y_col)
`
    );
  }

  if (resolvedKind === "ci_errorbar" || resolvedKind === "forest") {
    const valCol = isNumeric(yCol) ? yCol : pickMeasurementNumeric(preview);
    const byCol = groupCol && !isNumeric(groupCol) ? groupCol : xCol && !isNumeric(xCol) ? xCol : fallbackCat;
    if (valCol && byCol) {
      return wrapPlotScript(
        studyTitle,
        `
import numpy as np

cat_col = ${JSON.stringify(byCol)}
val_col = ${JSON.stringify(valCol)}
df = data[[cat_col, val_col]].copy()
df[val_col] = pd.to_numeric(df[val_col], errors="coerce")
df = df.dropna()
stats = df.groupby(cat_col)[val_col].agg(["count", "mean", "std"]).dropna()
stats["ci95"] = 1.96 * stats["std"] / np.sqrt(stats["count"].clip(lower=1))

fig, ax = plt.subplots(figsize=(7.4, 4.2))
${
  resolvedKind === "forest"
    ? `y_pos = range(len(stats))
ax.errorbar(stats["mean"], y_pos, xerr=stats["ci95"], fmt="s", color="#059669", ecolor="#0f172a", capsize=4)
ax.axvline(df[val_col].mean(), color="#64748b", linestyle="--", linewidth=1, label="Overall mean")
ax.set_yticks(list(y_pos))
ax.set_yticklabels(stats.index)
ax.invert_yaxis()
ax.legend(frameon=False)
ax.set(title=TITLE, xlabel=f"{val_col} (Mean +/- 95% CI)", ylabel=cat_col)`
    : `x_pos = range(len(stats))
ax.errorbar(x_pos, stats["mean"], yerr=stats["ci95"], fmt="o", color="#059669", ecolor="#0f172a", capsize=5, markersize=7)
ax.set_xticks(list(x_pos))
ax.set_xticklabels(stats.index, rotation=15 if len(stats) > 4 else 0)
ax.set(title=TITLE, xlabel=cat_col, ylabel=f"{val_col} (Mean +/- 95% CI)")`
}
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "violin") {
    const valCol = isNumeric(yCol) ? yCol : pickMeasurementNumeric(preview);
    const byCol = groupCol && !isNumeric(groupCol) ? groupCol : xCol && !isNumeric(xCol) ? xCol : preview.categoricalColumns[0];
    if (valCol && byCol) {
      return wrapPlotScript(
        studyTitle,
        `
cat_col = ${JSON.stringify(byCol)}
val_col = ${JSON.stringify(valCol)}
df = data[[cat_col, val_col]].copy()
df[val_col] = pd.to_numeric(df[val_col], errors="coerce")
df = df.dropna()
groups = df[cat_col].astype(str).value_counts().head(8).index.tolist()
series = [df.loc[df[cat_col].astype(str) == g, val_col].values for g in groups]

fig, ax = plt.subplots(figsize=(7.4, 4.3))
parts = ax.violinplot([s for s in series if len(s) > 0], showmedians=True)
for idx, body in enumerate(parts["bodies"]):
    body.set_facecolor(COLORS[idx % len(COLORS)])
    body.set_alpha(0.75)
ax.set_xticks(range(1, len(groups) + 1))
ax.set_xticklabels(groups, rotation=15 if len(groups) > 4 else 0)
ax.set(title=TITLE, xlabel=cat_col, ylabel=val_col)
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "bland_altman") {
    const colA = isNumeric(xCol) ? xCol : preview.numericColumns[0];
    const colB = isNumeric(yCol) ? yCol : preview.numericColumns.find((c) => c !== colA) || preview.numericColumns[1];
    if (colA && colB && colA !== colB) {
      return wrapPlotScript(
        studyTitle,
        `
col_a = ${JSON.stringify(colA)}
col_b = ${JSON.stringify(colB)}
df = data[[col_a, col_b]].apply(pd.to_numeric, errors="coerce").dropna()
means = (df[col_a] + df[col_b]) / 2.0
diffs = df[col_a] - df[col_b]
bias = diffs.mean()
sd_diff = diffs.std()

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.scatter(means, diffs, color="#059669", alpha=0.85, s=45)
ax.axhline(bias, color="#0f172a", linestyle="-", linewidth=1.3, label=f"Bias: {bias:.2f}")
ax.axhline(bias + 1.96 * sd_diff, color="#d97706", linestyle="--", linewidth=1.1, label="+1.96 SD")
ax.axhline(bias - 1.96 * sd_diff, color="#d97706", linestyle="--", linewidth=1.1, label="-1.96 SD")
ax.legend(frameon=False)
ax.set(title=TITLE, xlabel=f"Mean of {col_a} & {col_b}", ylabel=f"{col_a} - {col_b}")
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "box") {
    const valCol = isNumeric(yCol) ? yCol : pickMeasurementNumeric(preview);
    const byCol = groupCol && !isNumeric(groupCol) ? groupCol : xCol && !isNumeric(xCol) ? xCol : preview.categoricalColumns[0];

    if (valCol && byCol) {
      return wrapPlotScript(
        studyTitle,
        `
val_col = ${JSON.stringify(valCol)}
by_col = ${JSON.stringify(byCol)}
df = data[[by_col, val_col]].copy()
df[val_col] = pd.to_numeric(df[val_col], errors="coerce")
df = df.dropna()

top_groups = df[by_col].astype(str).value_counts().head(8).index.tolist()
grouped_vals = [df.loc[df[by_col].astype(str) == g, val_col].values for g in top_groups]

fig, ax = plt.subplots(figsize=(7.4, 4.3))
bp = ax.boxplot(grouped_vals, patch_artist=True, widths=0.5)
for idx, patch in enumerate(bp["boxes"]):
    patch.set_facecolor(COLORS[idx % len(COLORS)])
    patch.set_alpha(0.75)
    patch.set_edgecolor("#1e293b")
for median in bp["medians"]:
    median.set(color="#0f172a", linewidth=1.8)
ax.set_xticks(range(1, len(top_groups) + 1))
ax.set_xticklabels(top_groups, rotation=15 if len(top_groups) > 4 else 0)
ax.set(title=TITLE, xlabel=by_col, ylabel=val_col)
`
      );
    }

    if (preview.numericColumns.length >= 1) {
      const cols = preview.numericColumns.slice(0, 6);
      return wrapPlotScript(
        studyTitle,
        `
num_cols = ${JSON.stringify(cols)}
series = [pd.to_numeric(data[c], errors="coerce").dropna().values for c in num_cols]
valid = [(c, s) for c, s in zip(num_cols, series) if len(s) > 0]

fig, ax = plt.subplots(figsize=(7.2, 4.2))
bp = ax.boxplot([s for _, s in valid], patch_artist=True, widths=0.45)
for idx, patch in enumerate(bp["boxes"]):
    patch.set_facecolor(COLORS[idx % len(COLORS)])
    patch.set_alpha(0.75)
for median in bp["medians"]:
    median.set(color="#0f172a", linewidth=1.8)
ax.set_xticks(range(1, len(valid) + 1))
ax.set_xticklabels([c for c, _ in valid])
ax.set(title=TITLE, ylabel="Value")
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "pie") {
    const cat = xCol || fallbackCat;
    if (isNumeric(cat) && preview.categoricalColumns.length === 0) {
      return wrapPlotScript(
        studyTitle,
        `
col = ${JSON.stringify(cat)}
values = pd.to_numeric(data[col], errors="coerce").dropna()
binned = pd.qcut(values, q=min(4, max(2, values.nunique())), duplicates="drop").astype(str).value_counts()

fig, ax = plt.subplots(figsize=(6.8, 4.4))
ax.pie(
    binned.values,
    labels=binned.index,
    autopct="%1.1f%%",
    startangle=90,
    colors=COLORS[: len(binned)],
    wedgeprops={"width": 0.45, "edgecolor": "white", "linewidth": 2},
)
ax.set_title(f"{TITLE} ({col})")
`
      );
    }
    return wrapPlotScript(
      studyTitle,
      `
col = ${JSON.stringify(cat)}
counts = data[col].dropna().astype(str).value_counts()
if len(counts) > 6:
    top = counts.iloc[:6]
    top["Other"] = counts.iloc[6:].sum()
    counts = top

fig, ax = plt.subplots(figsize=(6.8, 4.4))
ax.pie(
    counts.values,
    labels=counts.index,
    autopct="%1.1f%%",
    startangle=90,
    colors=COLORS[: len(counts)],
    wedgeprops={"width": 0.45, "edgecolor": "white", "linewidth": 2},
)
ax.set_title(f"{TITLE} — {col}")
`
    );
  }

  if (resolvedKind === "heatmap") {
    if (preview.numericColumns.length >= 2) {
      const cols = preview.numericColumns.slice(0, 8);
      return wrapPlotScript(
        studyTitle,
        `
num_cols = ${JSON.stringify(cols)}
corr = data[num_cols].apply(pd.to_numeric, errors="coerce").corr().fillna(0)

fig, ax = plt.subplots(figsize=(6.8, 4.6))
im = ax.imshow(corr.values, cmap="YlGn", vmin=-1, vmax=1)
ax.set_xticks(range(len(num_cols)))
ax.set_yticks(range(len(num_cols)))
ax.set_xticklabels(num_cols, rotation=25, ha="right")
ax.set_yticklabels(num_cols)
for i in range(len(num_cols)):
    for j in range(len(num_cols)):
        val = corr.values[i, j]
        ax.text(j, i, f"{val:.2f}", ha="center", va="center", color="#0f172a" if abs(val) < 0.6 else "white", fontsize=9)
fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
ax.set_title(f"{TITLE} (Correlation Matrix)")
`
      );
    }

    const c1 = xCol && xCol !== yCol ? xCol : preview.categoricalColumns[0];
    const c2 = yCol && yCol !== c1 ? yCol : preview.categoricalColumns[1];
    if (c1 && c2) {
      return wrapPlotScript(
        studyTitle,
        `
row_col = ${JSON.stringify(c1)}
col_col = ${JSON.stringify(c2)}
ct = pd.crosstab(data[row_col].astype(str), data[col_col].astype(str)).iloc[:8, :8]

fig, ax = plt.subplots(figsize=(7.0, 4.5))
im = ax.imshow(ct.values, cmap="YlGn")
ax.set_xticks(range(len(ct.columns)))
ax.set_yticks(range(len(ct.index)))
ax.set_xticklabels(ct.columns, rotation=25, ha="right")
ax.set_yticklabels(ct.index)
for i in range(len(ct.index)):
    for j in range(len(ct.columns)):
        ax.text(j, i, str(ct.values[i, j]), ha="center", va="center", color="#0f172a", fontsize=9)
fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
ax.set(title=TITLE, xlabel=col_col, ylabel=row_col)
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "grouped_bar") {
    const primaryCat = xCol && !isNumeric(xCol) ? xCol : preview.categoricalColumns[0];
    const secondCat =
      groupCol && groupCol !== primaryCat && !isNumeric(groupCol)
        ? groupCol
        : preview.categoricalColumns.find((c) => c !== primaryCat);
    const valCol = isNumeric(yCol) ? yCol : pickMeasurementNumeric(preview);

    if (primaryCat && secondCat) {
      return wrapPlotScript(
        studyTitle,
        `
cat_a = ${JSON.stringify(primaryCat)}
cat_b = ${JSON.stringify(secondCat)}
ct = pd.crosstab(data[cat_a].astype(str), data[cat_b].astype(str)).head(8)

fig, ax = plt.subplots(figsize=(7.4, 4.2))
ct.plot(kind="bar", ax=ax, width=0.75, color=COLORS[: len(ct.columns)])
ax.tick_params(axis="x", rotation=15)
ax.legend(frameon=False, title=cat_b)
ax.set(title=TITLE, xlabel=cat_a, ylabel="Participants")
`
      );
    }

    if (primaryCat && valCol) {
      return wrapPlotScript(
        studyTitle,
        `
cat_col = ${JSON.stringify(primaryCat)}
val_col = ${JSON.stringify(valCol)}
df = data[[cat_col, val_col]].copy()
df[val_col] = pd.to_numeric(df[val_col], errors="coerce")
summary = df.dropna().groupby(cat_col)[val_col].agg(["mean", "median"]).head(8)

fig, ax = plt.subplots(figsize=(7.4, 4.2))
summary.plot(kind="bar", ax=ax, width=0.7, color=["#059669", "#0284c7"])
ax.tick_params(axis="x", rotation=15)
ax.legend(["Mean", "Median"], frameon=False)
ax.set(title=TITLE, xlabel=cat_col, ylabel=val_col)
`
      );
    }
    return buildBarFallback(fallbackCat, studyTitle);
  }

  if (resolvedKind === "line" || resolvedKind === "area") {
    const isArea = resolvedKind === "area";
    const xAxis = xCol || (isNumeric(preview.numericColumns[0]) ? preview.numericColumns[0] : fallbackCat);
    const yAxis = isNumeric(yCol) ? yCol : pickMeasurementNumeric(preview);
    const grp = groupCol && groupCol !== xAxis && groupCol !== yAxis ? groupCol : undefined;

    if (xAxis && yAxis && grp) {
      return wrapPlotScript(
        studyTitle,
        `
x_col = ${JSON.stringify(xAxis)}
y_col = ${JSON.stringify(yAxis)}
g_col = ${JSON.stringify(grp)}
df = data[[x_col, y_col, g_col]].copy()
df[y_col] = pd.to_numeric(df[y_col], errors="coerce")
df = df.dropna()

fig, ax = plt.subplots(figsize=(7.4, 4.2))
for idx, (label, sub) in enumerate(df.groupby(g_col)):
    sub_sorted = sub.sort_values(x_col)
    c = COLORS[idx % len(COLORS)]
    ax.plot(sub_sorted[x_col], sub_sorted[y_col], marker="o", linewidth=2, color=c, label=str(label))
    ${isArea ? `ax.fill_between(sub_sorted[x_col], sub_sorted[y_col], alpha=0.18, color=c)` : ""}
ax.legend(frameon=False, title=g_col)
ax.set(title=TITLE, xlabel=x_col, ylabel=y_col)
`
      );
    }

    if (xAxis && yAxis) {
      return wrapPlotScript(
        studyTitle,
        `
x_col = ${JSON.stringify(xAxis)}
y_col = ${JSON.stringify(yAxis)}
df = data[[x_col, y_col]].copy()
df[y_col] = pd.to_numeric(df[y_col], errors="coerce")
df = df.dropna().sort_values(x_col)

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.plot(df[x_col], df[y_col], marker="o", linewidth=2, color="#059669")
${isArea ? `ax.fill_between(df[x_col], df[y_col], alpha=0.22, color="#059669")` : ""}
ax.set(title=TITLE, xlabel=x_col, ylabel=y_col)
`
      );
    }

    if (yAxis) {
      return wrapPlotScript(
        studyTitle,
        `
y_col = ${JSON.stringify(yAxis)}
values = pd.to_numeric(data[y_col], errors="coerce").dropna().reset_index(drop=True)
x_vals = list(range(1, len(values) + 1))

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.plot(x_vals, values.values, marker="o", linewidth=2, color="#059669")
${isArea ? `ax.fill_between(x_vals, values.values, alpha=0.22, color="#059669")` : ""}
ax.set(title=TITLE, xlabel="Observation #", ylabel=y_col)
`
      );
    }

    return wrapPlotScript(
      studyTitle,
      `
col = ${JSON.stringify(fallbackCat)}
counts = data[col].dropna().astype(str).value_counts().head(10)

fig, ax = plt.subplots(figsize=(7.2, 4.2))
ax.plot(counts.index, counts.values, marker="o", linewidth=2, color="#059669")
${isArea ? `ax.fill_between(range(len(counts)), counts.values, alpha=0.22, color="#059669")` : ""}
ax.tick_params(axis="x", rotation=15)
ax.set(title=TITLE, xlabel=col, ylabel="Responses")
`
    );
  }

  // "bar"
  const barCat = xCol && !isNumeric(xCol) ? xCol : fallbackCat;
  const barVal = isNumeric(yCol) ? yCol : undefined;
  if (barCat && barVal && barCat !== barVal) {
    return wrapPlotScript(
      studyTitle,
      `
cat_col = ${JSON.stringify(barCat)}
val_col = ${JSON.stringify(barVal)}
df = data[[cat_col, val_col]].copy()
df[val_col] = pd.to_numeric(df[val_col], errors="coerce")
summary = df.dropna().groupby(cat_col)[val_col].mean().sort_values(ascending=False).head(10)

fig, ax = plt.subplots(figsize=(7.4, 4.2))
summary.plot(kind="barh", ax=ax, color="#059669")
ax.invert_yaxis()
ax.set(title=TITLE, xlabel=f"Mean {val_col}", ylabel=cat_col)
`
    );
  }

  if (barCat) {
    return buildBarFallback(barCat, studyTitle);
  }

  return wrapPlotScript(
    studyTitle,
    `
fig, ax = plt.subplots(figsize=(7, 4))
if "Submitted At" in data.columns:
    dates = pd.to_datetime(data["Submitted At"], errors="coerce").dt.date.value_counts().sort_index()
    dates.plot(kind="bar", ax=ax, color="#059669")
    ax.set_ylabel("Responses")
else:
    pd.Series([len(data)], index=["Total rows"]).plot(kind="bar", ax=ax, color="#059669")
ax.set_title(TITLE)
`
  );
}

/**
 * Generates a ready-to-run pandas + matplotlib starter script tailored to the loaded study dataset.
 */
export function buildStarterScriptForStudy(studyTitle: string, preview: StudyCsvPreview): string {
  return buildTemplateScriptForStudy("auto", studyTitle, preview);
}
