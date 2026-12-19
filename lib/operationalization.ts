import type { RecodeRule } from "@/app/researcher/studies/[id]/studyAnalysisHelpers";

export type MeasurementLevel =
  | "NOMINAL"
  | "ORDINAL"
  | "INTERVAL"
  | "RATIO"
  | "BINARY"
  | "CONTINUOUS";

export const MEASUREMENT_LEVEL_OPTIONS: ReadonlyArray<{
  value: MeasurementLevel;
  label: string;
}> = [
  { value: "NOMINAL", label: "Nominal (Categories)" },
  { value: "ORDINAL", label: "Ordinal (Ranked scale)" },
  { value: "BINARY", label: "Binary (2 categories)" },
  { value: "INTERVAL", label: "Interval" },
  { value: "RATIO", label: "Ratio / Absolute zero" },
  { value: "CONTINUOUS", label: "Continuous numeric" },
];

export interface VariableOperationalization {
  variableCode?: string;
  measurementLevel?: MeasurementLevel | "";
  unit?: string;
  operationalDefinition?: string;
  cutoffRule?: string;
}

export interface StudyOperationalizationStore {
  variableMeta: Record<string, VariableOperationalization>;
  recodes: RecodeRule[];
}

export interface NumericBinDefinition {
  label: string;
  min: number | null;
  max: number | null;
}

const STORAGE_PREFIX = "tinat:study-op:";

export function sanitizeVariableCode(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
}

export function hasVariableOperationalization(
  meta?: VariableOperationalization | null
): boolean {
  if (!meta) return false;
  return Boolean(
    meta.variableCode?.trim() ||
      meta.measurementLevel ||
      meta.unit?.trim() ||
      meta.operationalDefinition?.trim() ||
      meta.cutoffRule?.trim()
  );
}

export function formatOperationalizationSummary(
  meta?: VariableOperationalization | null
): string {
  if (!meta) return "";
  const parts: string[] = [];
  if (meta.variableCode?.trim()) parts.push(meta.variableCode.trim());
  if (meta.measurementLevel) parts.push(meta.measurementLevel.toLowerCase());
  if (meta.unit?.trim()) parts.push(`unit: ${meta.unit.trim()}`);
  if (meta.cutoffRule?.trim()) parts.push(`cutoff: ${meta.cutoffRule.trim()}`);
  if (meta.operationalDefinition?.trim()) {
    parts.push(meta.operationalDefinition.trim());
  }
  return parts.join(" · ");
}

/**
 * Parses numeric binning expressions such as "<25, 25-44, >=45" or labeled
 * expressions such as "Insufficient: <7, Adequate: >=7", with an optional numeric cutoff fallback.
 */
export function parseNumericBinsSpec(
  spec: string,
  fallbackCutoff?: string
): NumericBinDefinition[] {
  const trimmedSpec = spec.trim();
  const cutoffNum =
    typeof fallbackCutoff === "string" && fallbackCutoff.trim()
      ? Number(fallbackCutoff.trim())
      : Number.NaN;

  if (!trimmedSpec || trimmedSpec === "<cutoff, >=cutoff") {
    if (Number.isFinite(cutoffNum)) {
      return [
        { label: `< ${cutoffNum}`, min: null, max: cutoffNum },
        { label: `≥ ${cutoffNum}`, min: cutoffNum, max: null },
      ];
    }
    return [];
  }

  const tokens = trimmedSpec
    .split(/[,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);

  const parsed: NumericBinDefinition[] = [];
  for (const token of tokens) {
    const colonIdx = token.indexOf(":");
    const customLabel =
      colonIdx > 0 ? token.slice(0, colonIdx).trim() : "";
    const expr = colonIdx > 0 ? token.slice(colonIdx + 1).trim() : token;

    const lt = expr.match(/^<\s*(-?\d+(?:\.\d+)?)$/);
    const lte = expr.match(/^<=\s*(-?\d+(?:\.\d+)?)$/);
    const gte = expr.match(/^>=\s*(-?\d+(?:\.\d+)?)$/);
    const gt = expr.match(/^>\s*(-?\d+(?:\.\d+)?)$/);
    const rng = expr.match(/^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$/);

    if (lt) {
      parsed.push({
        label: customLabel || `< ${Number(lt[1])}`,
        min: null,
        max: Number(lt[1]),
      });
    } else if (lte) {
      parsed.push({
        label: customLabel || `<= ${Number(lte[1])}`,
        min: null,
        max: Number(lte[1]) + 1e-9,
      });
    } else if (gte) {
      parsed.push({
        label: customLabel || `>= ${Number(gte[1])}`,
        min: Number(gte[1]),
        max: null,
      });
    } else if (gt) {
      parsed.push({
        label: customLabel || `> ${Number(gt[1])}`,
        min: Number(gt[1]) + 1e-9,
        max: null,
      });
    } else if (rng) {
      const low = Number(rng[1]);
      const high = Number(rng[2]);
      if (low <= high) {
        parsed.push({
          label: customLabel || `${low}-${high}`,
          min: low,
          max: high + 1e-9,
        });
      }
    }
  }

  if (parsed.length >= 2) return parsed;

  if (Number.isFinite(cutoffNum)) {
    return [
      { label: `< ${cutoffNum}`, min: null, max: cutoffNum },
      { label: `≥ ${cutoffNum}`, min: cutoffNum, max: null },
    ];
  }

  return [];
}

export function loadStudyOperationalization(
  studyId: string
): StudyOperationalizationStore {
  if (typeof window === "undefined" || !studyId) {
    return { variableMeta: {}, recodes: [] };
  }
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${studyId}`);
    if (!raw) return { variableMeta: {}, recodes: [] };
    const parsed = JSON.parse(raw) as Partial<StudyOperationalizationStore> | null;
    return {
      variableMeta:
        parsed?.variableMeta && typeof parsed.variableMeta === "object"
          ? parsed.variableMeta
          : {},
      recodes: Array.isArray(parsed?.recodes) ? parsed.recodes : [],
    };
  } catch {
    return { variableMeta: {}, recodes: [] };
  }
}

export function saveStudyOperationalization(
  studyId: string,
  store: StudyOperationalizationStore
): void {
  if (typeof window === "undefined" || !studyId) return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${studyId}`,
      JSON.stringify(store)
    );
  } catch {
    // Ignore storage quota / privacy mode errors cleanly
  }
}
