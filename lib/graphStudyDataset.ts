export interface StudyCsvPreview {
  headers: string[];
  rows: string[][];
  rowCount: number;
  numericColumns: string[];
  categoricalColumns: string[];
}

export type GraphTemplateKind = "auto" | "bar" | "hist" | "scatter";

const METADATA_COLUMNS = new Set(["Respondent Code", "Submitted At"]);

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
 * Builds a clean matplotlib template ("auto" | "bar" | "hist" | "scatter") adapted to the active dataset.
 */
export function buildTemplateScriptForStudy(
  template: GraphTemplateKind,
  studyTitle: string,
  preview: StudyCsvPreview
): string {
  if (template === "auto") {
    return buildStarterScriptForStudy(studyTitle, preview);
  }

  const safeTitle = JSON.stringify(studyTitle || "Dataset");
  const numCols = preview.numericColumns;
  const catCol = preview.categoricalColumns[0];

  if (template === "hist") {
    const col = numCols[0];
    if (!col) return buildStarterScriptForStudy(studyTitle, preview);
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
col = ${JSON.stringify(col)}
values = pd.to_numeric(data[col], errors="coerce").dropna()

fig, ax = plt.subplots(figsize=(7, 4.2))
ax.hist(values, bins=min(12, max(4, values.nunique())), color="#059669", edgecolor="white")
ax.spines[["top", "right"]].set_visible(False)
ax.set(title=${safeTitle}, xlabel=col, ylabel="Count")
fig.tight_layout()
`;
  }

  if (template === "scatter") {
    const xCol = numCols[0];
    const yCol = numCols[1] || numCols[0];
    if (!xCol) return buildStarterScriptForStudy(studyTitle, preview);
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
x_col = ${JSON.stringify(xCol)}
y_col = ${JSON.stringify(yCol)}
df = data[[x_col, y_col]].apply(pd.to_numeric, errors="coerce").dropna()

fig, ax = plt.subplots(figsize=(7, 4.2))
ax.scatter(df[x_col], df[y_col], color="#059669", alpha=0.8, edgecolors="white", linewidth=0.5)
ax.spines[["top", "right"]].set_visible(False)
ax.set(title=${safeTitle}, xlabel=x_col, ylabel=y_col)
fig.tight_layout()
`;
  }

  // "bar"
  const barCat = catCol || preview.headers.find((h) => !METADATA_COLUMNS.has(h)) || preview.headers[0];
  if (!barCat) return buildStarterScriptForStudy(studyTitle, preview);
  return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
col = ${JSON.stringify(barCat)}
counts = data[col].dropna().astype(str).value_counts().head(10)

fig, ax = plt.subplots(figsize=(7.2, 4.2))
counts.plot(kind="barh", ax=ax, color="#059669")
ax.invert_yaxis()
ax.spines[["top", "right"]].set_visible(False)
ax.set(title=${safeTitle}, xlabel="Count", ylabel=col)
fig.tight_layout()
`;
}

/**
 * Generates a ready-to-run pandas + matplotlib starter script tailored to the loaded study dataset.
 */
export function buildStarterScriptForStudy(studyTitle: string, preview: StudyCsvPreview): string {
  const safeTitle = JSON.stringify(studyTitle || "Study Dataset");
  const numCol = preview.numericColumns[0];
  const catCol = preview.categoricalColumns[0];

  if (preview.rowCount === 0) {
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
print("Columns:", list(data.columns))
print("Rows:", len(data))

# This study has 0 responses yet; collect responses or add sample rows below to plot.
fig, ax = plt.subplots(figsize=(7, 3.5))
ax.text(0.5, 0.5, f"No responses yet ({len(data.columns)} columns loaded)", ha="center", va="center")
ax.set_title(${safeTitle})
fig.tight_layout()
`;
  }

  if (catCol && numCol) {
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
cat_col = ${JSON.stringify(catCol)}
num_col = ${JSON.stringify(numCol)}

data[num_col] = pd.to_numeric(data[num_col], errors="coerce")
summary = (
    data.dropna(subset=[cat_col, num_col])
    .groupby(cat_col)[num_col]
    .mean()
    .sort_values(ascending=False)
    .head(10)
)

fig, ax = plt.subplots(figsize=(7.5, 4.2))
summary.plot(kind="barh", ax=ax, color="#059669")
ax.invert_yaxis()
ax.set_title(${safeTitle})
ax.set_xlabel(f"Mean {num_col}")
ax.set_ylabel(cat_col)
fig.tight_layout()
`;
  }

  if (numCol) {
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
num_col = ${JSON.stringify(numCol)}
values = pd.to_numeric(data[num_col], errors="coerce").dropna()

fig, ax = plt.subplots(figsize=(7, 4))
ax.hist(values, bins=min(12, max(4, values.nunique())), color="#059669", edgecolor="white")
ax.set_title(${safeTitle})
ax.set_xlabel(num_col)
ax.set_ylabel("Participants")
fig.tight_layout()
`;
  }

  if (catCol) {
    return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
col = ${JSON.stringify(catCol)}
counts = data[col].dropna().astype(str).value_counts().head(10)

fig, ax = plt.subplots(figsize=(7.5, 4.2))
counts.plot(kind="barh", ax=ax, color="#059669")
ax.invert_yaxis()
ax.set_title(${safeTitle})
ax.set_xlabel("Responses")
ax.set_ylabel(col)
fig.tight_layout()
`;
  }

  return `import pandas as pd
import matplotlib.pyplot as plt

data = pd.read_csv("/dataset.csv")
print("Columns:", list(data.columns))

fig, ax = plt.subplots(figsize=(7, 4))
if "Submitted At" in data.columns:
    dates = pd.to_datetime(data["Submitted At"], errors="coerce").dt.date.value_counts().sort_index()
    dates.plot(kind="bar", ax=ax, color="#059669")
    ax.set_ylabel("Responses")
else:
    pd.Series([len(data)], index=["Total rows"]).plot(kind="bar", ax=ax, color="#059669")
ax.set_title(${safeTitle})
fig.tight_layout()
`;
}
