import { bin, deviation, extent, mean, quantileSorted } from "d3-array";
import {
  inferDefaultMapping,
  parseCsvPreview,
  parseCsvTable,
  recommendTemplateForStudy,
  type GraphColumnMapping,
  type GraphTemplateKind,
} from "./graphStudyDataset";

export type D3ChartKind = Exclude<GraphTemplateKind, "auto">;
export type D3PaletteId = "emerald" | "clinical" | "slate" | "viridis";

export const D3_PALETTES: Record<D3PaletteId, { label: string; colors: string[] }> = {
  emerald: {
    label: "Tinat Emerald",
    colors: ["#059669", "#0d9488", "#0284c7", "#d97706", "#475569", "#7c3aed", "#db2777"],
  },
  clinical: {
    label: "Clinical",
    colors: ["#0f766e", "#1d4ed8", "#b45309", "#6d28d9", "#be123c", "#334155"],
  },
  slate: {
    label: "Monochrome",
    colors: ["#0f172a", "#334155", "#64748b", "#059669", "#0284c7", "#94a3b8"],
  },
  viridis: {
    label: "Viridis",
    colors: ["#440154", "#3b528b", "#21918c", "#5ec962", "#90d743"],
  },
};

export interface BoxSummaryItem {
  label: string;
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  outliers: number[];
}

export interface ViolinSummaryItem {
  label: string;
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  density: Array<{ value: number; density: number }>;
}

export interface ErrorBarItem {
  label: string;
  n: number;
  mean: number;
  sd: number;
  se: number;
  ciLow: number;
  ciHigh: number;
}

export interface ForestItem {
  label: string;
  n: number;
  estimate: number;
  ciLow: number;
  ciHigh: number;
}

export type D3PreparedFigure =
  | {
      kind: "bar";
      title: string;
      items: Array<{ label: string; value: number; count: number }>;
      xLabel: string;
      yLabel: string;
      isMean: boolean;
    }
  | {
      kind: "grouped_bar";
      title: string;
      categories: string[];
      seriesNames: string[];
      rows: Array<{ category: string; values: Record<string, number> }>;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "line" | "area";
      title: string;
      isArea: boolean;
      xMode: "number" | "category";
      xCategories?: string[];
      series: Array<{ name: string; points: Array<{ x: number | string; y: number }> }>;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "hist";
      title: string;
      bins: Array<{ x0: number; x1: number; count: number }>;
      mean: number | null;
      median: number | null;
      total: number;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "box";
      title: string;
      items: BoxSummaryItem[];
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "violin";
      title: string;
      items: ViolinSummaryItem[];
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "ci_errorbar";
      title: string;
      items: ErrorBarItem[];
      overallMean: number | null;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "forest";
      title: string;
      items: ForestItem[];
      referenceValue: number;
      referenceLabel: string;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "scatter";
      title: string;
      points: Array<{ x: number; y: number; group: string }>;
      groups: string[];
      trendLine?: { slope: number; intercept: number; r: number; r2: number; xMin: number; xMax: number };
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "bland_altman";
      title: string;
      points: Array<{ mean: number; diff: number; index: number }>;
      bias: number;
      sdDiff: number;
      upperLoA: number;
      lowerLoA: number;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "pie";
      title: string;
      slices: Array<{ label: string; count: number; pct: number }>;
      total: number;
      xLabel: string;
    }
  | {
      kind: "heatmap";
      title: string;
      xLabels: string[];
      yLabels: string[];
      cells: Array<{ x: string; y: string; value: number; formatted: string }>;
      isCorrelation: boolean;
      zMin: number;
      zMax: number;
      xLabel: string;
      yLabel: string;
    }
  | {
      kind: "empty";
      title: string;
      reason: string;
    };

function toFiniteNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("<5 (Suppressed")) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function cleanCategory(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith("<5 (Suppressed")) return null;
  return trimmed;
}

function summarizeBox(label: string, values: number[]): BoxSummaryItem | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantileSorted(sorted, 0.25) ?? sorted[0];
  const median = quantileSorted(sorted, 0.5) ?? sorted[0];
  const q3 = quantileSorted(sorted, 0.75) ?? sorted[sorted.length - 1];
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const nonOutliers = sorted.filter((v) => v >= lowFence && v <= highFence);
  const min = nonOutliers.length > 0 ? nonOutliers[0] : sorted[0];
  const max = nonOutliers.length > 0 ? nonOutliers[nonOutliers.length - 1] : sorted[sorted.length - 1];
  const outliers = sorted.filter((v) => v < lowFence || v > highFence);
  const avg = mean(sorted) ?? median;

  return { label, n: sorted.length, min, q1, median, q3, max, mean: avg, outliers };
}

function buildKernelDensity(values: number[]): Array<{ value: number; density: number }> {
  const sorted = [...values].sort((a, b) => a - b);
  const minVal = sorted[0];
  const maxVal = sorted[sorted.length - 1];
  if (minVal === maxVal) {
    return [
      { value: minVal - 0.5, density: 0 },
      { value: minVal, density: 1 },
      { value: minVal + 0.5, density: 0 },
    ];
  }
  const sd = deviation(sorted) ?? (maxVal - minVal) / 4;
  const bandwidth = Math.max((maxVal - minVal) * 0.08, 1.06 * (sd || 1) * Math.pow(sorted.length, -0.2));
  const steps = 28;
  const pad = bandwidth * 0.8;
  const start = minVal - pad;
  const end = maxVal + pad;
  const stepSize = (end - start) / steps;

  const rawCurve: Array<{ value: number; density: number }> = [];
  for (let i = 0; i <= steps; i += 1) {
    const x = start + i * stepSize;
    let sum = 0;
    for (const v of sorted) {
      const u = (x - v) / bandwidth;
      if (Math.abs(u) <= 1) {
        sum += 0.75 * (1 - u * u);
      }
    }
    rawCurve.push({ value: x, density: sum / (sorted.length * bandwidth) });
  }
  const peak = Math.max(...rawCurve.map((p) => p.density), 1e-9);
  return rawCurve.map((p) => ({ value: p.value, density: p.density / peak }));
}

function pearsonCorrelation(xs: number[], ys: number[]): { r: number; slope: number; intercept: number } | null {
  if (xs.length < 2 || xs.length !== ys.length) return null;
  const mx = mean(xs);
  const my = mean(ys);
  if (mx === undefined || my === undefined) return null;

  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  if (dx2 === 0 || dy2 === 0) return null;
  const r = num / Math.sqrt(dx2 * dy2);
  const slope = num / dx2;
  const intercept = my - slope * mx;
  return { r, slope, intercept };
}

function buildBarData(
  title: string,
  headers: string[],
  rows: string[][],
  catCol: string,
  valCol: string | undefined,
  colIndex: Map<string, number>
): D3PreparedFigure {
  const catIdx = colIndex.get(catCol);
  if (catIdx === undefined) {
    return { kind: "empty", title, reason: "Choose an X or category column to plot." };
  }

  const valIdx = valCol && valCol !== catCol ? colIndex.get(valCol) : undefined;
  if (valIdx !== undefined) {
    const groups = new Map<string, number[]>();
    for (const row of rows) {
      const cat = cleanCategory(row[catIdx]);
      const val = toFiniteNumber(row[valIdx]);
      if (!cat || val === null) continue;
      const arr = groups.get(cat) ?? [];
      arr.push(val);
      groups.set(cat, arr);
    }
    const items = Array.from(groups.entries())
      .map(([label, vals]) => ({
        label,
        value: mean(vals) ?? 0,
        count: vals.length,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);

    if (items.length === 0) {
      return { kind: "empty", title, reason: `No paired values found for "${catCol}" and "${valCol}".` };
    }
    return {
      kind: "bar",
      title,
      items,
      xLabel: `Mean ${valCol}`,
      yLabel: catCol,
      isMean: true,
    };
  }

  const counts = new Map<string, number>();
  for (const row of rows) {
    const cat = cleanCategory(row[catIdx]);
    if (!cat) continue;
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  const items = Array.from(counts.entries())
    .map(([label, count]) => ({ label, value: count, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  if (items.length === 0) {
    return { kind: "empty", title, reason: `No non-empty categories found in "${catCol}".` };
  }
  return {
    kind: "bar",
    title,
    items,
    xLabel: "Responses",
    yLabel: catCol,
    isMean: false,
  };
}

/**
 * Computes clean, structured D3 plot data directly from CSV text, chart template, and axis mapping.
 */
export function prepareD3FigureData(
  template: GraphTemplateKind,
  title: string,
  cleanCsvText: string,
  mapping?: GraphColumnMapping
): D3PreparedFigure {
  const { headers, rows } = parseCsvTable(cleanCsvText);
  if (headers.length === 0 || rows.length === 0) {
    return {
      kind: "empty",
      title: title || "Study Visualization",
      reason: rows.length === 0 ? "No rows available in the current selection." : "No columns selected.",
    };
  }

  const preview = parseCsvPreview(cleanCsvText);
  const resolvedKind = template === "auto" ? recommendTemplateForStudy(preview) : template;
  const defaults = inferDefaultMapping(resolvedKind, preview);
  const xCol = mapping?.xCol ?? defaults.xCol;
  const yCol = mapping?.yCol ?? defaults.yCol;
  const groupCol = mapping?.groupCol ?? defaults.groupCol;

  const colIndex = new Map(headers.map((h, idx) => [h, idx]));
  const isNumeric = (col?: string) => Boolean(col && preview.numericColumns.includes(col));
  const fallbackCat =
    preview.categoricalColumns[0] ||
    headers.find((h) => h !== "Respondent Code" && h !== "Submitted At" && h !== "Submission Timestamp") ||
    headers[0];
  const measureNum = preview.numericColumns.find((c) => !/^(id|index|row|week|day|month|year|step|order|time)$/i.test(c)) || preview.numericColumns[0];

  if (resolvedKind === "hist") {
    const targetCol = isNumeric(yCol) ? yCol : isNumeric(xCol) ? xCol : measureNum;
    if (!targetCol) {
      return buildBarData(title, headers, rows, fallbackCat, undefined, colIndex);
    }
    const idx = colIndex.get(targetCol);
    const values = idx === undefined ? [] : rows.map((r) => toFiniteNumber(r[idx])).filter((v): v is number => v !== null);
    if (values.length === 0) {
      return { kind: "empty", title, reason: `No numeric values found in "${targetCol}".` };
    }

    const sorted = [...values].sort((a, b) => a - b);
    const [minV, maxV] = extent(sorted) as [number, number];
    const uniqueCount = new Set(sorted).size;
    const thresholdCount = minV === maxV ? 1 : Math.min(12, Math.max(4, uniqueCount));
    const binner = bin<number, number>().thresholds(thresholdCount);
    const computed = minV === maxV
      ? [{ x0: minV - 0.5, x1: minV + 0.5, count: sorted.length }]
      : binner(sorted).map((b) => ({
          x0: b.x0 ?? minV,
          x1: b.x1 ?? maxV,
          count: b.length,
        }));

    return {
      kind: "hist",
      title,
      bins: computed,
      mean: mean(sorted) ?? null,
      median: quantileSorted(sorted, 0.5) ?? null,
      total: sorted.length,
      xLabel: targetCol,
      yLabel: "Participants",
    };
  }

  if (resolvedKind === "scatter") {
    const xNum = isNumeric(xCol) ? xCol : preview.numericColumns[0];
    const yNum = isNumeric(yCol)
      ? yCol
      : preview.numericColumns.find((c) => c !== xNum) || preview.numericColumns[0];
    if (!xNum || !yNum) {
      return { kind: "empty", title, reason: "Select two numeric columns for a scatter plot." };
    }
    const xIdx = colIndex.get(xNum);
    const yIdx = colIndex.get(yNum);
    if (xIdx === undefined || yIdx === undefined) {
      return { kind: "empty", title, reason: "Selected columns were not found." };
    }
    const gIdx =
      groupCol && groupCol !== xNum && groupCol !== yNum ? colIndex.get(groupCol) : undefined;

    const points: Array<{ x: number; y: number; group: string }> = [];
    const xs: number[] = [];
    const ys: number[] = [];
    const groupSet = new Set<string>();

    for (const row of rows) {
      const x = toFiniteNumber(row[xIdx]);
      const y = toFiniteNumber(row[yIdx]);
      if (x === null || y === null) continue;
      const g = gIdx !== undefined ? cleanCategory(row[gIdx]) || "Other" : "Participants";
      groupSet.add(g);
      points.push({ x, y, group: g });
      xs.push(x);
      ys.push(y);
    }

    if (points.length === 0) {
      return { kind: "empty", title, reason: `No paired numeric values found for "${xNum}" and "${yNum}".` };
    }

    const corr = pearsonCorrelation(xs, ys);
    const [xMin, xMax] = extent(xs) as [number, number];
    const trendLine =
      corr && xMin !== xMax
        ? {
            slope: corr.slope,
            intercept: corr.intercept,
            r: corr.r,
            r2: corr.r * corr.r,
            xMin,
            xMax,
          }
        : undefined;

    return {
      kind: "scatter",
      title,
      points,
      groups: Array.from(groupSet).slice(0, 7),
      trendLine,
      xLabel: xNum,
      yLabel: yNum,
    };
  }

  if (resolvedKind === "bland_altman") {
    const colA = isNumeric(xCol) ? xCol : preview.numericColumns[0];
    const colB = isNumeric(yCol)
      ? yCol
      : preview.numericColumns.find((c) => c !== colA) || preview.numericColumns[1];
    if (!colA || !colB || colA === colB) {
      return { kind: "empty", title, reason: "Select two distinct numeric columns for a Bland–Altman agreement plot." };
    }
    const idxA = colIndex.get(colA);
    const idxB = colIndex.get(colB);
    if (idxA === undefined || idxB === undefined) {
      return { kind: "empty", title, reason: "Selected columns were not found." };
    }

    const points: Array<{ mean: number; diff: number; index: number }> = [];
    rows.forEach((row, idx) => {
      const a = toFiniteNumber(row[idxA]);
      const b = toFiniteNumber(row[idxB]);
      if (a === null || b === null) return;
      points.push({ mean: (a + b) / 2, diff: a - b, index: idx + 1 });
    });

    if (points.length < 2) {
      return { kind: "empty", title, reason: "At least 2 paired numeric observations are required." };
    }
    const diffs = points.map((p) => p.diff);
    const bias = mean(diffs) ?? 0;
    const sdDiff = deviation(diffs) ?? 0;
    return {
      kind: "bland_altman",
      title,
      points,
      bias,
      sdDiff,
      upperLoA: bias + 1.96 * sdDiff,
      lowerLoA: bias - 1.96 * sdDiff,
      xLabel: `Mean of ${colA} & ${colB}`,
      yLabel: `${colA} − ${colB}`,
    };
  }

  if (resolvedKind === "box" || resolvedKind === "violin") {
    const valCol = isNumeric(yCol) ? yCol : measureNum;
    const byCol =
      groupCol && !isNumeric(groupCol)
        ? groupCol
        : xCol && !isNumeric(xCol)
          ? xCol
          : preview.categoricalColumns[0];

    if (valCol && byCol) {
      const vIdx = colIndex.get(valCol);
      const bIdx = colIndex.get(byCol);
      if (vIdx !== undefined && bIdx !== undefined) {
        const grouped = new Map<string, number[]>();
        for (const row of rows) {
          const grp = cleanCategory(row[bIdx]);
          const val = toFiniteNumber(row[vIdx]);
          if (!grp || val === null) continue;
          const list = grouped.get(grp) ?? [];
          list.push(val);
          grouped.set(grp, list);
        }
        const entries = Array.from(grouped.entries())
          .sort((a, b) => b[1].length - a[1].length)
          .slice(0, 8);

        if (resolvedKind === "box") {
          const items = entries
            .map(([label, vals]) => summarizeBox(label, vals))
            .filter((item): item is BoxSummaryItem => item !== null);
          if (items.length > 0) {
            return { kind: "box", title, items, xLabel: byCol, yLabel: valCol };
          }
        } else {
          const items = entries
            .map(([label, vals]) => {
              const boxStats = summarizeBox(label, vals);
              if (!boxStats) return null;
              return {
                label,
                n: boxStats.n,
                min: boxStats.min,
                q1: boxStats.q1,
                median: boxStats.median,
                q3: boxStats.q3,
                max: boxStats.max,
                mean: boxStats.mean,
                density: buildKernelDensity(vals),
              };
            })
            .filter((item): item is ViolinSummaryItem => item !== null);
          if (items.length > 0) {
            return { kind: "violin", title, items, xLabel: byCol, yLabel: valCol };
          }
        }
      }
    }

    if (preview.numericColumns.length >= 1) {
      const cols = preview.numericColumns.slice(0, 6);
      const series = cols
        .map((c) => {
          const idx = colIndex.get(c)!;
          return [c, rows.map((r) => toFiniteNumber(r[idx])).filter((v): v is number => v !== null)] as const;
        })
        .filter(([, vals]) => vals.length > 0);

      if (resolvedKind === "box") {
        const items = series
          .map(([c, vals]) => summarizeBox(c, vals))
          .filter((item): item is BoxSummaryItem => item !== null);
        if (items.length > 0) {
          return { kind: "box", title, items, xLabel: "Variable", yLabel: "Value" };
        }
      } else {
        const items = series
          .map(([c, vals]) => {
            const boxStats = summarizeBox(c, vals);
            if (!boxStats) return null;
            return {
              label: c,
              n: boxStats.n,
              min: boxStats.min,
              q1: boxStats.q1,
              median: boxStats.median,
              q3: boxStats.q3,
              max: boxStats.max,
              mean: boxStats.mean,
              density: buildKernelDensity(vals),
            };
          })
          .filter((item): item is ViolinSummaryItem => item !== null);
        if (items.length > 0) {
          return { kind: "violin", title, items, xLabel: "Variable", yLabel: "Value" };
        }
      }
    }
    return { kind: "empty", title, reason: "Select a numeric metric to render a distribution plot." };
  }

  if (resolvedKind === "ci_errorbar" || resolvedKind === "forest") {
    // Support explicit effect-size tables in Forest Plot if OR/HR/Estimate + CI columns exist
    if (resolvedKind === "forest") {
      const estCol = headers.find((h) => /^(or|rr|hr|estimate|effect|odds_ratio|mean_diff)$/i.test(h.trim()));
      const lowCol = headers.find((h) => /^(ci_low|lower|lcl|ci_lower)$/i.test(h.trim()));
      const highCol = headers.find((h) => /^(ci_high|upper|ucl|ci_upper)$/i.test(h.trim()));
      const labelCol = xCol || preview.categoricalColumns[0] || headers[0];
      if (estCol && lowCol && highCol && labelCol) {
        const lIdx = colIndex.get(labelCol)!;
        const eIdx = colIndex.get(estCol)!;
        const loIdx = colIndex.get(lowCol)!;
        const hiIdx = colIndex.get(highCol)!;
        const explicitItems: ForestItem[] = [];
        for (const row of rows.slice(0, 14)) {
          const label = cleanCategory(row[lIdx]);
          const estimate = toFiniteNumber(row[eIdx]);
          const ciLow = toFiniteNumber(row[loIdx]);
          const ciHigh = toFiniteNumber(row[hiIdx]);
          if (!label || estimate === null || ciLow === null || ciHigh === null) continue;
          explicitItems.push({ label, n: 1, estimate, ciLow, ciHigh });
        }
        if (explicitItems.length > 0) {
          const isRatio = /^(or|rr|hr|odds_ratio)$/i.test(estCol.trim());
          return {
            kind: "forest",
            title,
            items: explicitItems,
            referenceValue: isRatio ? 1 : 0,
            referenceLabel: isRatio ? "Null (1.0)" : "Null (0)",
            xLabel: `${estCol} (95% CI)`,
            yLabel: labelCol,
          };
        }
      }
    }

    const valCol = isNumeric(yCol) ? yCol : measureNum;
    const byCol =
      groupCol && !isNumeric(groupCol)
        ? groupCol
        : xCol && !isNumeric(xCol)
          ? xCol
          : fallbackCat;

    if (!valCol || !byCol) {
      return { kind: "empty", title, reason: "Select a categorical X column and numeric Y metric for 95% CIs." };
    }
    const vIdx = colIndex.get(valCol);
    const bIdx = colIndex.get(byCol);
    if (vIdx === undefined || bIdx === undefined) {
      return { kind: "empty", title, reason: "Selected columns were not found." };
    }

    const grouped = new Map<string, number[]>();
    const allVals: number[] = [];
    for (const row of rows) {
      const grp = cleanCategory(row[bIdx]);
      const val = toFiniteNumber(row[vIdx]);
      if (!grp || val === null) continue;
      allVals.push(val);
      const list = grouped.get(grp) ?? [];
      list.push(val);
      grouped.set(grp, list);
    }

    const errorItems: ErrorBarItem[] = Array.from(grouped.entries())
      .map(([label, vals]) => {
        const m = mean(vals) ?? 0;
        const sd = vals.length > 1 ? deviation(vals) ?? 0 : 0;
        const se = vals.length > 0 ? sd / Math.sqrt(vals.length) : 0;
        const margin = 1.96 * se;
        return { label, n: vals.length, mean: m, sd, se, ciLow: m - margin, ciHigh: m + margin };
      })
      .sort((a, b) => b.mean - a.mean)
      .slice(0, 12);

    if (errorItems.length === 0) {
      return { kind: "empty", title, reason: `No paired values found for "${byCol}" and "${valCol}".` };
    }
    const overallMean = mean(allVals) ?? errorItems[0].mean;

    if (resolvedKind === "forest") {
      return {
        kind: "forest",
        title,
        items: errorItems.map((it) => ({
          label: it.label,
          n: it.n,
          estimate: it.mean,
          ciLow: it.ciLow,
          ciHigh: it.ciHigh,
        })),
        referenceValue: overallMean,
        referenceLabel: `Overall (${overallMean.toFixed(2)})`,
        xLabel: `${valCol} (Mean ± 95% CI)`,
        yLabel: byCol,
      };
    }

    return {
      kind: "ci_errorbar",
      title,
      items: errorItems,
      overallMean,
      xLabel: byCol,
      yLabel: `${valCol} (Mean ± 95% CI)`,
    };
  }

  if (resolvedKind === "pie") {
    const cat = xCol || fallbackCat;
    const idx = colIndex.get(cat);
    if (idx === undefined) {
      return { kind: "empty", title, reason: "Select a categorical column for the donut chart." };
    }
    const counts = new Map<string, number>();
    for (const row of rows) {
      const val = cleanCategory(row[idx]);
      if (!val) continue;
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    if (sorted.length === 0) {
      return { kind: "empty", title, reason: `No responses found for "${cat}".` };
    }
    const top = sorted.slice(0, 6);
    if (sorted.length > 6) {
      const otherCount = sorted.slice(6).reduce((acc, [, c]) => acc + c, 0);
      top.push(["Other", otherCount]);
    }
    const total = top.reduce((acc, [, c]) => acc + c, 0);
    return {
      kind: "pie",
      title,
      slices: top.map(([label, count]) => ({
        label,
        count,
        pct: total > 0 ? (count / total) * 100 : 0,
      })),
      total,
      xLabel: cat,
    };
  }

  if (resolvedKind === "heatmap") {
    const hasExplicitCatPair =
      xCol &&
      yCol &&
      xCol !== yCol &&
      !isNumeric(xCol) &&
      !isNumeric(yCol);

    if (!hasExplicitCatPair && preview.numericColumns.length >= 2) {
      const cols = preview.numericColumns.slice(0, 8);
      const colVectors = cols.map((c) => {
        const idx = colIndex.get(c)!;
        return rows.map((r) => toFiniteNumber(r[idx]));
      });
      const cells: Array<{ x: string; y: string; value: number; formatted: string }> = [];
      for (let i = 0; i < cols.length; i += 1) {
        for (let j = 0; j < cols.length; j += 1) {
          let val = 0;
          if (i === j) {
            val = 1;
          } else {
            const xs: number[] = [];
            const ys: number[] = [];
            for (let k = 0; k < rows.length; k += 1) {
              const a = colVectors[i][k];
              const b = colVectors[j][k];
              if (a !== null && b !== null) {
                xs.push(a);
                ys.push(b);
              }
            }
            val = pearsonCorrelation(xs, ys)?.r ?? 0;
          }
          cells.push({
            x: cols[j],
            y: cols[i],
            value: val,
            formatted: val.toFixed(2),
          });
        }
      }
      return {
        kind: "heatmap",
        title,
        xLabels: cols,
        yLabels: cols,
        cells,
        isCorrelation: true,
        zMin: -1,
        zMax: 1,
        xLabel: "Variables",
        yLabel: "Variables",
      };
    }

    const c1 = xCol && xCol !== yCol ? xCol : preview.categoricalColumns[0];
    const c2 = yCol && yCol !== c1 ? yCol : preview.categoricalColumns[1];
    if (c1 && c2) {
      const i1 = colIndex.get(c1);
      const i2 = colIndex.get(c2);
      if (i1 !== undefined && i2 !== undefined) {
        const rowTotals = new Map<string, number>();
        const colTotals = new Map<string, number>();
        const matrix = new Map<string, number>();

        for (const row of rows) {
          const v1 = cleanCategory(row[i1]);
          const v2 = cleanCategory(row[i2]);
          if (!v1 || !v2) continue;
          rowTotals.set(v1, (rowTotals.get(v1) ?? 0) + 1);
          colTotals.set(v2, (colTotals.get(v2) ?? 0) + 1);
          const key = `${v1}\0${v2}`;
          matrix.set(key, (matrix.get(key) ?? 0) + 1);
        }

        const yLabels = Array.from(rowTotals.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([k]) => k);
        const xLabels = Array.from(colTotals.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([k]) => k);

        let maxCount = 1;
        const cells: Array<{ x: string; y: string; value: number; formatted: string }> = [];
        for (const y of yLabels) {
          for (const x of xLabels) {
            const count = matrix.get(`${y}\0${x}`) ?? 0;
            if (count > maxCount) maxCount = count;
            cells.push({ x, y, value: count, formatted: String(count) });
          }
        }
        if (cells.length > 0) {
          return {
            kind: "heatmap",
            title,
            xLabels,
            yLabels,
            cells,
            isCorrelation: false,
            zMin: 0,
            zMax: maxCount,
            xLabel: c2,
            yLabel: c1,
          };
        }
      }
    }
    return buildBarData(title, headers, rows, fallbackCat, undefined, colIndex);
  }

  if (resolvedKind === "grouped_bar") {
    const primaryCat = xCol && !isNumeric(xCol) ? xCol : preview.categoricalColumns[0];
    const secondCat =
      groupCol && groupCol !== primaryCat && !isNumeric(groupCol)
        ? groupCol
        : preview.categoricalColumns.find((c) => c !== primaryCat);
    const valCol = isNumeric(yCol) ? yCol : measureNum;

    if (primaryCat && secondCat) {
      const i1 = colIndex.get(primaryCat)!;
      const i2 = colIndex.get(secondCat)!;
      const counts1 = new Map<string, number>();
      const counts2 = new Map<string, number>();
      const cross = new Map<string, number>();

      for (const row of rows) {
        const a = cleanCategory(row[i1]);
        const b = cleanCategory(row[i2]);
        if (!a || !b) continue;
        counts1.set(a, (counts1.get(a) ?? 0) + 1);
        counts2.set(b, (counts2.get(b) ?? 0) + 1);
        cross.set(`${a}\0${b}`, (cross.get(`${a}\0${b}`) ?? 0) + 1);
      }
      const categories = Array.from(counts1.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([k]) => k);
      const seriesNames = Array.from(counts2.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([k]) => k);

      if (categories.length > 0 && seriesNames.length > 0) {
        return {
          kind: "grouped_bar",
          title,
          categories,
          seriesNames,
          rows: categories.map((category) => ({
            category,
            values: Object.fromEntries(
              seriesNames.map((s) => [s, cross.get(`${category}\0${s}`) ?? 0])
            ),
          })),
          xLabel: primaryCat,
          yLabel: "Participants",
        };
      }
    }

    if (primaryCat && valCol) {
      const i1 = colIndex.get(primaryCat)!;
      const vIdx = colIndex.get(valCol)!;
      const grouped = new Map<string, number[]>();
      for (const row of rows) {
        const a = cleanCategory(row[i1]);
        const v = toFiniteNumber(row[vIdx]);
        if (!a || v === null) continue;
        const arr = grouped.get(a) ?? [];
        arr.push(v);
        grouped.set(a, arr);
      }
      const entries = Array.from(grouped.entries()).slice(0, 8);
      if (entries.length > 0) {
        return {
          kind: "grouped_bar",
          title,
          categories: entries.map(([k]) => k),
          seriesNames: ["Mean", "Median"],
          rows: entries.map(([category, vals]) => {
            const sorted = [...vals].sort((a, b) => a - b);
            return {
              category,
              values: {
                Mean: mean(sorted) ?? 0,
                Median: quantileSorted(sorted, 0.5) ?? 0,
              },
            };
          }),
          xLabel: primaryCat,
          yLabel: valCol,
        };
      }
    }

    return buildBarData(title, headers, rows, fallbackCat, undefined, colIndex);
  }

  if (resolvedKind === "line" || resolvedKind === "area") {
    const isArea = resolvedKind === "area";
    const xAxis = xCol || (isNumeric(preview.numericColumns[0]) ? preview.numericColumns[0] : fallbackCat);
    const yAxis = isNumeric(yCol) ? yCol : measureNum;
    const grp = groupCol && groupCol !== xAxis && groupCol !== yAxis ? groupCol : undefined;

    if (xAxis && yAxis) {
      const xIdx = colIndex.get(xAxis)!;
      const yIdx = colIndex.get(yAxis)!;
      const gIdx = grp ? colIndex.get(grp) : undefined;
      const xIsNum = isNumeric(xAxis);

      const seriesMap = new Map<string, Array<{ x: number | string; y: number }>>();
      for (const row of rows) {
        const y = toFiniteNumber(row[yIdx]);
        if (y === null) continue;
        const xVal = xIsNum ? toFiniteNumber(row[xIdx]) : cleanCategory(row[xIdx]);
        if (xVal === null) continue;
        const seriesKey = gIdx !== undefined ? cleanCategory(row[gIdx]) || "Other" : yAxis;
        const pts = seriesMap.get(seriesKey) ?? [];
        pts.push({ x: xVal, y });
        seriesMap.set(seriesKey, pts);
      }

      if (seriesMap.size > 0) {
        const categories = !xIsNum
          ? Array.from(
              new Set(
                Array.from(seriesMap.values())
                  .flat()
                  .map((p) => String(p.x))
              )
            ).slice(0, 20)
          : undefined;

        const series = Array.from(seriesMap.entries())
          .slice(0, 7)
          .map(([name, pts]) => ({
            name,
            points: xIsNum
              ? [...pts].sort((a, b) => Number(a.x) - Number(b.x))
              : pts,
          }));

        return {
          kind: resolvedKind,
          title,
          isArea,
          xMode: xIsNum ? "number" : "category",
          xCategories: categories,
          series,
          xLabel: xAxis,
          yLabel: yAxis,
        };
      }
    }

    if (yAxis) {
      const yIdx = colIndex.get(yAxis)!;
      const pts: Array<{ x: number; y: number }> = [];
      let obs = 1;
      for (const row of rows) {
        const y = toFiniteNumber(row[yIdx]);
        if (y !== null) {
          pts.push({ x: obs, y });
          obs += 1;
        }
      }
      if (pts.length > 0) {
        return {
          kind: resolvedKind,
          title,
          isArea,
          xMode: "number",
          series: [{ name: yAxis, points: pts }],
          xLabel: "Observation #",
          yLabel: yAxis,
        };
      }
    }

    const catIdx = colIndex.get(fallbackCat);
    if (catIdx !== undefined) {
      const counts = new Map<string, number>();
      for (const row of rows) {
        const c = cleanCategory(row[catIdx]);
        if (c) counts.set(c, (counts.get(c) ?? 0) + 1);
      }
      const entries = Array.from(counts.entries()).slice(0, 12);
      if (entries.length > 0) {
        return {
          kind: resolvedKind,
          title,
          isArea,
          xMode: "category",
          xCategories: entries.map(([k]) => k),
          series: [
            {
              name: "Responses",
              points: entries.map(([x, y]) => ({ x, y })),
            },
          ],
          xLabel: fallbackCat,
          yLabel: "Responses",
        };
      }
    }
    return { kind: "empty", title, reason: "Select a numeric metric to plot a trend." };
  }

  // Default: "bar"
  const barCat = xCol && !isNumeric(xCol) ? xCol : fallbackCat;
  const barVal = isNumeric(yCol) ? yCol : undefined;
  return buildBarData(title, headers, rows, barCat, barVal, colIndex);
}
