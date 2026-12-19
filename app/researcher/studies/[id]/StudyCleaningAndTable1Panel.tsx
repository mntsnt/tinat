"use client";

import { useMemo, useState } from "react";
import {
  Table as TableIcon,
  Download,
  Copy,
  Check,
  ShieldCheck,
  AlertTriangle,
  Database,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { useToast } from "@/app/components/ui/Toast";
import {
  chiSquarePValue,
  fisherExact2x2,
  kruskalWallisTest,
  mannWhitneyUTest,
  oneWayAnova,
  summarizeNumeric,
  welchTTest,
} from "@/lib/biostatistics";
import {
  AnalysisVariable,
  QuestionData,
  RecodeRule,
  ResponseItem,
  ResponseQualityAudit,
  extractNumericValue,
  getMissingCellsForQuestion,
  normalizeOptionText,
  resolveVariableCategoricalValue,
  resolveVariableNumericValue,
} from "./studyAnalysisHelpers";
import {
  MEASUREMENT_LEVEL_OPTIONS,
  sanitizeVariableCode,
  type MeasurementLevel,
  type VariableOperationalization,
} from "@/lib/operationalization";

interface StudyCleaningAndTable1PanelProps {
  studyTitle: string;
  questions: QuestionData[];
  variables: AnalysisVariable[];
  variableMeta?: Record<string, VariableOperationalization>;
  recodes?: RecodeRule[];
  onUpdateVariableMeta?: (questionId: string, next: VariableOperationalization) => void;
  allResponses: ResponseItem[];
  filteredResponses: ResponseItem[];
  qualityAudit: ResponseQualityAudit;
  excludedIds: Set<string>;
  includedResponseIds: Set<string>;
  onToggleExcludeId: (id: string) => void;
  onResetExcludedIds: () => void;
}

interface Table1Row {
  variable: string;
  level: string;
  overall: string;
  byGroup: Record<string, string>;
  pValueText: string;
  testNote: string;
  isHeader?: boolean;
}

function formatP(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return "—";
  if (p < 0.001) return "< 0.001";
  return p.toFixed(3);
}

export function StudyCleaningAndTable1Panel({
  studyTitle,
  questions,
  variables,
  variableMeta = {},
  recodes = [],
  onUpdateVariableMeta,
  allResponses,
  filteredResponses,
  qualityAudit,
  excludedIds,
  includedResponseIds,
  onToggleExcludeId,
  onResetExcludedIds,
}: StudyCleaningAndTable1PanelProps) {
  const { success: toastSuccess } = useToast();
  const [subView, setSubView] = useState<"table1" | "cleaning" | "codebook">("table1");
  const [editingCodebookId, setEditingCodebookId] = useState<string | null>(null);
  const [stratifyVarId, setStratifyVarId] = useState<string>("none");
  const [numericFormat, setNumericFormat] = useState<"mean_sd" | "median_iqr">("mean_sd");
  const [copiedTable, setCopiedTable] = useState(false);

  const categoricalVars = useMemo(
    () => variables.filter((v) => v.kind === "categorical" && (v.categories?.length || 0) >= 2),
    [variables]
  );

  const stratifyVar = useMemo(
    () => categoricalVars.find((v) => v.id === stratifyVarId) || null,
    [categoricalVars, stratifyVarId]
  );

  const stratifyGroups = useMemo(() => {
    if (!stratifyVar) return [];
    const present = new Set<string>();
    filteredResponses.forEach((resp) => {
      const val = resolveVariableCategoricalValue(resp, stratifyVar, questions);
      if (val) present.add(val);
    });
    const ordered = (stratifyVar.categories || []).filter((c) => present.has(c));
    present.forEach((c) => {
      if (!ordered.includes(c)) ordered.push(c);
    });
    return ordered;
  }, [stratifyVar, filteredResponses, questions]);

  // Build Manuscript Table 1
  const table1Rows = useMemo<Table1Row[]>(() => {
    const rows: Table1Row[] = [];
    const groupBucket = new Map<string, ResponseItem[]>();
    if (stratifyVar) {
      stratifyGroups.forEach((g) => groupBucket.set(g, []));
      filteredResponses.forEach((r) => {
        const val = resolveVariableCategoricalValue(r, stratifyVar, questions);
        if (val && groupBucket.has(val)) groupBucket.get(val)!.push(r);
      });
    }

    variables.forEach((v) => {
      if (stratifyVar && v.id === stratifyVar.id) return;
      if (v.kind === "text" || v.kind === "multichoice") return;

      if (v.kind === "numeric") {
        const allVals = filteredResponses
          .map((r) => resolveVariableNumericValue(r, v))
          .filter((n): n is number => n !== null);
        if (allVals.length === 0) return;

        const overallSum = summarizeNumeric(allVals);
        const fmt = (s: ReturnType<typeof summarizeNumeric>) =>
          s.n === 0
            ? "—"
            : numericFormat === "mean_sd"
            ? `${s.mean.toFixed(2)} ± ${s.sd.toFixed(2)}`
            : `${s.median.toFixed(1)} [${s.q1.toFixed(1)}–${s.q3.toFixed(1)}]`;

        const byGroup: Record<string, string> = {};
        const groupSeries: Array<{ name: string; values: number[] }> = [];

        stratifyGroups.forEach((g) => {
          const vals = (groupBucket.get(g) || [])
            .map((r) => resolveVariableNumericValue(r, v))
            .filter((n): n is number => n !== null);
          byGroup[g] = fmt(summarizeNumeric(vals));
          if (vals.length >= 2) groupSeries.push({ name: g, values: vals });
        });

        let pText = "—";
        let testNote = "";
        if (stratifyVar && groupSeries.length >= 2) {
          if (numericFormat === "mean_sd") {
            const res =
              groupSeries.length === 2
                ? welchTTest(groupSeries[0], groupSeries[1])
                : oneWayAnova(groupSeries);
            if (res) {
              pText = formatP(res.pValue);
              testNote = groupSeries.length === 2 ? "Welch t" : "ANOVA";
            }
          } else {
            const res =
              groupSeries.length === 2
                ? mannWhitneyUTest(groupSeries[0], groupSeries[1])
                : kruskalWallisTest(groupSeries);
            if (res) {
              pText = formatP(res.pValue);
              testNote = groupSeries.length === 2 ? "Mann-Whitney" : "Kruskal-Wallis";
            }
          }
        }

        rows.push({
          variable: `${v.code}: ${v.label}`,
          level: numericFormat === "mean_sd" ? "Mean ± SD" : "Median [IQR]",
          overall: fmt(overallSum),
          byGroup,
          pValueText: pText,
          testNote,
        });
        return;
      }

      if (v.kind === "categorical") {
        const categories = Array.from(
          new Set([
            ...(v.categories || []),
            ...filteredResponses
              .map((r) => resolveVariableCategoricalValue(r, v, questions))
              .filter((x): x is string => Boolean(x)),
          ])
        );
        if (categories.length === 0) return;

        const validOverall = filteredResponses
          .map((r) => resolveVariableCategoricalValue(r, v, questions))
          .filter((x): x is string => Boolean(x));

        let pText = "—";
        let testNote = "";

        if (stratifyVar && stratifyGroups.length >= 2) {
          const activeCats = categories.filter((cat) =>
            validOverall.some((val) => val === cat)
          );
          if (activeCats.length >= 2) {
            const counts = activeCats.map((cat) =>
              stratifyGroups.map(
                (g) =>
                  (groupBucket.get(g) || []).filter(
                    (r) => resolveVariableCategoricalValue(r, v, questions) === cat
                  ).length
              )
            );
            const rowSums = counts.map((r) => r.reduce((s, c) => s + c, 0));
            const colSums = stratifyGroups.map((_, j) =>
              counts.reduce((s, r) => s + r[j], 0)
            );
            const nTotal = rowSums.reduce((s, c) => s + c, 0);
            if (nTotal >= 4 && rowSums.every((r) => r > 0) && colSums.every((c) => c > 0)) {
              let hasLowExpected = false;
              let chi2 = 0;
              for (let i = 0; i < activeCats.length; i++) {
                for (let j = 0; j < stratifyGroups.length; j++) {
                  const exp = (rowSums[i] * colSums[j]) / nTotal;
                  if (exp < 5) hasLowExpected = true;
                  if (exp > 0) chi2 += (counts[i][j] - exp) ** 2 / exp;
                }
              }
              if (activeCats.length === 2 && stratifyGroups.length === 2 && hasLowExpected) {
                pText = formatP(
                  fisherExact2x2(counts[0][0], counts[0][1], counts[1][0], counts[1][1])
                );
                testNote = "Fisher exact";
              } else {
                const df = (activeCats.length - 1) * (stratifyGroups.length - 1);
                pText = formatP(chiSquarePValue(chi2, df));
                testNote = hasLowExpected ? "χ² (sparse)" : "χ²";
              }
            }
          }
        }

        rows.push({
          variable: `${v.code}: ${v.label}`,
          level: "",
          overall: `n = ${validOverall.length}`,
          byGroup: Object.fromEntries(
            stratifyGroups.map((g) => {
              const gn = (groupBucket.get(g) || []).filter((r) =>
                Boolean(resolveVariableCategoricalValue(r, v, questions))
              ).length;
              return [g, `n = ${gn}`];
            })
          ),
          pValueText: pText,
          testNote,
          isHeader: true,
        });

        categories.forEach((cat) => {
          const count = validOverall.filter((x) => x === cat).length;
          const pct = validOverall.length > 0 ? ((count / validOverall.length) * 100).toFixed(1) : "0.0";
          const byGroup: Record<string, string> = {};
          stratifyGroups.forEach((g) => {
            const gVals = (groupBucket.get(g) || [])
              .map((r) => resolveVariableCategoricalValue(r, v, questions))
              .filter((x): x is string => Boolean(x));
            const gc = gVals.filter((x) => x === cat).length;
            const gPct = gVals.length > 0 ? ((gc / gVals.length) * 100).toFixed(1) : "0.0";
            byGroup[g] = `${gc} (${gPct}%)`;
          });
          rows.push({
            variable: "",
            level: cat,
            overall: `${count} (${pct}%)`,
            byGroup,
            pValueText: "",
            testNote: "",
          });
        });
      }
    });

    return rows;
  }, [variables, stratifyVar, stratifyGroups, filteredResponses, questions, numericFormat]);

  const handleExportTable1Csv = () => {
    const headers = [
      "Characteristic",
      "Level / Metric",
      `Overall (N=${filteredResponses.length})`,
      ...stratifyGroups.map((g) => {
        const gn = filteredResponses.filter(
          (r) => stratifyVar && resolveVariableCategoricalValue(r, stratifyVar, questions) === g
        ).length;
        return `${g} (n=${gn})`;
      }),
      ...(stratifyGroups.length >= 2 ? ["p-value", "Test"] : []),
    ];

    const escape = (v: string) => `"${(v || "").replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escape).join(","),
      ...table1Rows.map((row) =>
        [
          row.variable,
          row.level,
          row.overall,
          ...stratifyGroups.map((g) => row.byGroup[g] || ""),
          ...(stratifyGroups.length >= 2 ? [row.pValueText, row.testNote] : []),
        ]
          .map(escape)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${studyTitle.slice(0, 32).replace(/[^a-z0-9_-]/gi, "_")}_table1.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTable1Tsv = async () => {
    const headers = [
      "Characteristic",
      "Category / Metric",
      `Overall (N=${filteredResponses.length})`,
      ...stratifyGroups,
      ...(stratifyGroups.length >= 2 ? ["p-value"] : []),
    ];
    const lines = [
      headers.join("\t"),
      ...table1Rows.map((r) =>
        [
          r.variable || `  ${r.level}`,
          r.variable && r.level ? r.level : "",
          r.overall,
          ...stratifyGroups.map((g) => r.byGroup[g] || ""),
          ...(stratifyGroups.length >= 2 ? [r.pValueText] : []),
        ].join("\t")
      ),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedTable(true);
    toastSuccess("Table 1 copied", "Paste directly into Word, Google Docs, or Excel.");
    setTimeout(() => setCopiedTable(false), 2500);
  };

  // Codebook summary
  const codebookRows = useMemo(() => {
    return questions.map((q, idx) => {
      const expectedCellsPerResponse =
        q.type === "MULTIPLE_CHOICE_GRID" || q.type === "CHECKBOX_GRID"
          ? Math.max(1, q.rows?.length || 0)
          : 1;
      const possibleCells = filteredResponses.length * expectedCellsPerResponse;
      const missing = filteredResponses.reduce(
        (total, response) => total + getMissingCellsForQuestion(response, q).length,
        0
      );
      const valid = Math.max(0, possibleCells - missing);
      const missingPct =
        possibleCells > 0 ? ((missing / possibleCells) * 100).toFixed(1) : "0.0";
      const outliers = qualityAudit.outlierCountsByQuestion.get(q.id) || 0;
      const valuesHint =
        q.type === "NUMBER"
          ? "Numeric"
          : q.type === "LINEAR_SCALE"
          ? `Scale ${q.scaleMin ?? 1}–${q.scaleMax ?? 5}`
          : q.type === "YES_NO"
          ? "Yes / No"
          : q.options && q.options.length > 0
          ? q.options.map((o) => o.text).slice(0, 4).join(", ") + (q.options.length > 4 ? ` (+${q.options.length - 4})` : "")
          : "Open text";

      return {
        code: variableMeta[q.id]?.variableCode?.trim() || `Q${idx + 1}`,
        question: q,
        meta: variableMeta[q.id],
        valid,
        missing,
        missingPct,
        outliers,
        valuesHint,
      };
    });
  }, [questions, filteredResponses, qualityAudit, variableMeta]);

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "table1", label: "Table 1 (Manuscript Summary)", icon: TableIcon },
            { id: "cleaning", label: `Data Cleaning & Audit (${qualityAudit.flaggedIds.size} flagged)`, icon: ShieldCheck },
            { id: "codebook", label: "Codebook & Completeness", icon: Database },
          ].map((item) => {
            const Icon = item.icon;
            const active = subView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id as typeof subView)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-emerald-600 text-white"
                    : "border border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <Badge variant="outline" className="text-xs font-mono">
          Active Cohort N = {filteredResponses.length}
        </Badge>
      </div>

      {/* ── VIEW 1: TABLE 1 ── */}
      {subView === "table1" && (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base sm:text-lg font-bold">
                  Table 1 — Baseline Cohort Characteristics
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Publication-style descriptive breakdown with optional subgroup stratification and automatic hypothesis tests.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={stratifyVarId}
                  onChange={(e) => setStratifyVarId(e.target.value)}
                  aria-label="Stratify Table 1 by variable"
                  className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground"
                >
                  <option value="none">No stratification (Overall only)</option>
                  {categoricalVars.map((v) => (
                    <option key={v.id} value={v.id}>
                      Stratify by {v.code}: {v.label.slice(0, 34)}
                    </option>
                  ))}
                </select>

                <div className="flex rounded-md border border-border bg-muted/50 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setNumericFormat("mean_sd")}
                    className={`rounded-sm px-2.5 py-1 font-medium ${
                      numericFormat === "mean_sd" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                    }`}
                  >
                    Mean ± SD
                  </button>
                  <button
                    type="button"
                    onClick={() => setNumericFormat("median_iqr")}
                    className={`rounded-sm px-2.5 py-1 font-medium ${
                      numericFormat === "median_iqr" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                    }`}
                  >
                    Median [IQR]
                  </button>
                </div>

                <Button type="button" variant="outline" size="sm" onClick={handleCopyTable1Tsv} className="h-8 gap-1.5 text-xs">
                  {copiedTable ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy Table
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleExportTable1Csv} className="h-8 gap-1.5 text-xs">
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {table1Rows.length === 0 ? (
              <div className="p-10 text-center text-sm text-muted-foreground">
                Add categorical or numeric responses to generate Table 1.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm text-left border-collapse">
                  <thead className="bg-muted/50 border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="p-3 font-semibold">Characteristic</th>
                      <th className="p-3 font-semibold">Overall (N={filteredResponses.length})</th>
                      {stratifyGroups.map((g) => {
                        const gn = filteredResponses.filter(
                          (r) => stratifyVar && resolveVariableCategoricalValue(r, stratifyVar, questions) === g
                        ).length;
                        return (
                          <th key={g} className="p-3 font-semibold">
                            {g} (n={gn})
                          </th>
                        );
                      })}
                      {stratifyGroups.length >= 2 && (
                        <th className="p-3 font-semibold text-right">p-value</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {table1Rows.map((row, idx) => (
                      <tr
                        key={`${row.variable}-${row.level}-${idx}`}
                        className={row.isHeader ? "bg-muted/20 font-semibold" : "hover:bg-muted/20"}
                      >
                        <td className="p-3">
                          {row.variable ? (
                            <div>
                              <span className="font-semibold text-foreground">{row.variable}</span>
                              {row.level && (
                                <span className="ml-1.5 text-[11px] text-muted-foreground">({row.level})</span>
                              )}
                            </div>
                          ) : (
                            <span className="pl-4 text-muted-foreground">{row.level}</span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-xs text-foreground">{row.overall}</td>
                        {stratifyGroups.map((g) => (
                          <td key={g} className="p-3 font-mono text-xs text-foreground">
                            {row.byGroup[g] || "—"}
                          </td>
                        ))}
                        {stratifyGroups.length >= 2 && (
                          <td className="p-3 text-right font-mono text-xs">
                            {row.pValueText ? (
                              <span
                                className={
                                  row.pValueText === "< 0.001" || (parseFloat(row.pValueText) < 0.05)
                                    ? "font-bold text-emerald-700 dark:text-emerald-400"
                                    : "text-muted-foreground"
                                }
                              >
                                {row.pValueText}
                                {row.testNote && (
                                  <span className="block text-[10px] font-sans opacity-75">{row.testNote}</span>
                                )}
                              </span>
                            ) : null}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── VIEW 2: DATA CLEANING & QUALITY AUDIT ── */}
      {subView === "cleaning" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase text-muted-foreground">Total Collected</p>
                <p className="text-2xl font-bold mt-1">{allResponses.length}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase text-muted-foreground">Missing Required</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{qualityAudit.missingRequiredIds.size}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase text-muted-foreground">Duplicate Patterns</p>
                <p className="text-2xl font-bold text-rose-600 mt-1">{qualityAudit.duplicateSignatureIds.size}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] font-semibold uppercase text-muted-foreground">Numeric Outliers (IQR)</p>
                <p className="text-2xl font-bold text-blue-600 mt-1">{qualityAudit.outlierResponseIds.size}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="border-b border-border flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base font-bold">Record-Level Cleaning Workbench</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Temporarily exclude noisy, duplicate, or required-incomplete records from analysis and SPSS export. Raw submissions are never deleted.
                </p>
              </div>
              {excludedIds.size > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={onResetExcludedIds} className="gap-1.5 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" />
                  Restore {excludedIds.size} excluded
                </Button>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="sticky top-0 bg-muted/80 backdrop-blur-xs border-b border-border text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Respondent</th>
                      <th className="p-3">Mode</th>
                      <th className="p-3">Submitted</th>
                      <th className="p-3">Quality Status</th>
                      <th className="p-3">Missing cells</th>
                      {questions.slice(0, 3).map((q, i) => (
                        <th key={q.id} className="p-3 max-w-[140px] truncate" title={q.text}>
                          Q{i + 1}: {q.text.slice(0, 22)}
                        </th>
                      ))}
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {allResponses.slice(0, 100).map((resp, idx) => {
                      const reasons = qualityAudit.reasonsByResponseId.get(resp.id) || [];
                      const missingCells = qualityAudit.missingCellsByResponseId.get(resp.id) || [];
                      const isExcluded = excludedIds.has(resp.id);
                      const includedInAnalysis = includedResponseIds.has(resp.id);
                      return (
                        <tr key={resp.id} className={includedInAnalysis ? "hover:bg-muted/20" : "bg-muted/40 opacity-60"}>
                          <td className="p-3 font-mono font-semibold">
                            {resp.respondentCode || `#${idx + 1}`}
                          </td>
                          <td className="p-3 text-muted-foreground">
                            {resp.collectionMethod === "FIELD_COLLECTED" ? "Field" : "Online"}
                          </td>
                          <td className="p-3 text-muted-foreground whitespace-nowrap">
                            {new Date(resp.submittedAt).toLocaleDateString()}
                          </td>
                          <td className="p-3">
                            {reasons.length === 0 ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                <ShieldCheck className="h-3.5 w-3.5" /> Clean
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                {reasons[0]}
                              </span>
                            )}
                            {!includedInAnalysis && (
                              <span className="mt-1 block text-[10px] text-muted-foreground">
                                Outside active analysis cohort
                              </span>
                            )}
                          </td>
                          <td className="p-3 max-w-[220px] text-amber-700 dark:text-amber-300">
                            {missingCells.length === 0 ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span title={missingCells.map((cell) => {
                                const questionIndex = questions.findIndex((q) => q.id === cell.questionId);
                                const question = questions[questionIndex];
                                return `Q${questionIndex + 1}${cell.rowLabel ? ` (${cell.rowLabel})` : ""}: ${question?.text || ""}`;
                              }).join("\n")}>
                                {missingCells.slice(0, 3).map((cell) => {
                                  const questionIndex = questions.findIndex((q) => q.id === cell.questionId);
                                  return `Q${questionIndex + 1}${cell.rowLabel ? ` · ${cell.rowLabel}` : ""}`;
                                }).join(", ")}
                                {missingCells.length > 3 ? ` +${missingCells.length - 3}` : ""}
                              </span>
                            )}
                          </td>
                          {questions.slice(0, 3).map((q) => {
                            const ans = resp.answers.find((a) => a.questionId === q.id);
                            const num = extractNumericValue(ans);
                            const txt = normalizeOptionText(q, ans?.textValue);
                            const missing = getMissingCellsForQuestion(resp, q).length > 0;
                            return (
                              <td key={q.id} className={`p-3 max-w-[140px] truncate font-mono ${missing ? "bg-amber-500/10 text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}>
                                {num !== null ? num : txt || (missing ? "Missing" : "—")}
                              </td>
                            );
                          })}
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => onToggleExcludeId(resp.id)}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                                isExcluded
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                  : "border-border text-muted-foreground hover:text-foreground hover:bg-muted"
                              }`}
                            >
                              <EyeOff className="h-3 w-3" />
                              {isExcluded ? "Include" : "Exclude"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {allResponses.length > 100 && (
                <p className="p-3 text-[11px] text-muted-foreground border-t border-border">
                  Showing first 100 records. Use the global &ldquo;Exclude flagged records&rdquo; toggle above to clean all flagged entries across the full dataset.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── VIEW 3: CODEBOOK & COMPLETENESS ── */}
      {subView === "codebook" && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="border-b border-border">
              <CardTitle className="text-base font-bold">Study Data Dictionary &amp; Variable Operationalization</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Variable codes, measurement levels, operational definitions, valid counts, and missingness for your current filtered cohort.
              </p>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs sm:text-sm text-left border-collapse">
                <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="p-3">Var</th>
                    <th className="p-3">Question Label &amp; Operationalization</th>
                    <th className="p-3">Type / Scale</th>
                    <th className="p-3">Valid cells</th>
                    <th className="p-3">Missing</th>
                    <th className="p-3">Values / Range</th>
                    {onUpdateVariableMeta && <th className="p-3 text-right">Edit</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {codebookRows.map((row) => {
                    const isEditing = editingCodebookId === row.question.id;
                    const meta = row.meta;
                    return (
                      <tr key={row.question.id} className="hover:bg-muted/20 align-top">
                        <td className="p-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {row.code}
                        </td>
                        <td className="p-3 max-w-md space-y-1">
                          <p className="font-medium text-foreground">{row.question.text}</p>
                          {(meta?.operationalDefinition || meta?.unit || meta?.cutoffRule) && !isEditing && (
                            <p className="text-[11px] text-muted-foreground">
                              {meta.unit ? `[${meta.unit}] ` : ""}
                              {meta.operationalDefinition || ""}
                              {meta.cutoffRule ? ` (${meta.cutoffRule})` : ""}
                            </p>
                          )}
                          {isEditing && onUpdateVariableMeta && (
                            <div className="mt-2 space-y-2 rounded-md border border-border bg-muted/20 p-2.5">
                              <div className="grid gap-2 sm:grid-cols-3">
                                <input
                                  type="text"
                                  value={meta?.variableCode || ""}
                                  onChange={(e) =>
                                    onUpdateVariableMeta(row.question.id, {
                                      ...meta,
                                      variableCode: sanitizeVariableCode(e.target.value),
                                    })
                                  }
                                  placeholder="Code (e.g. SLEEP_HRS)"
                                  className="rounded border border-border bg-background px-2 py-1 text-xs font-mono"
                                />
                                <select
                                  value={meta?.measurementLevel || ""}
                                  onChange={(e) =>
                                    onUpdateVariableMeta(row.question.id, {
                                      ...meta,
                                      measurementLevel: e.target.value as MeasurementLevel | "",
                                    })
                                  }
                                  className="rounded border border-border bg-background px-2 py-1 text-xs"
                                >
                                  <option value="">Scale: Auto</option>
                                  {MEASUREMENT_LEVEL_OPTIONS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={meta?.unit || ""}
                                  onChange={(e) =>
                                    onUpdateVariableMeta(row.question.id, {
                                      ...meta,
                                      unit: e.target.value,
                                    })
                                  }
                                  placeholder="Unit (e.g. mmHg)"
                                  className="rounded border border-border bg-background px-2 py-1 text-xs"
                                />
                              </div>
                              <textarea
                                rows={2}
                                value={meta?.operationalDefinition || ""}
                                onChange={(e) =>
                                  onUpdateVariableMeta(row.question.id, {
                                    ...meta,
                                    operationalDefinition: e.target.value,
                                  })
                                }
                                placeholder="Operational definition & coding criteria..."
                                className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
                              />
                            </div>
                          )}
                        </td>
                        <td className="p-3 space-y-1">
                          <Badge variant="outline" className="text-[10px] font-mono">{row.question.type}</Badge>
                          {meta?.measurementLevel && (
                            <span className="block text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                              {meta.measurementLevel}
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono">{row.valid}</td>
                        <td className="p-3 font-mono">
                          <span className={Number(row.missingPct) > 10 ? "text-amber-600 font-semibold" : "text-muted-foreground"}>
                            {row.missing} ({row.missingPct}%)
                          </span>
                          {row.outliers > 0 && (
                            <span className="block text-[10px] text-blue-600">{row.outliers} IQR outliers</span>
                          )}
                        </td>
                        <td className="p-3 text-xs text-muted-foreground max-w-xs">{row.valuesHint}</td>
                        {onUpdateVariableMeta && (
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => setEditingCodebookId(isEditing ? null : row.question.id)}
                              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                            >
                              {isEditing ? "Done" : "Operationalize"}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {recodes.length > 0 && (
            <Card>
              <CardHeader className="border-b border-border pb-3">
                <CardTitle className="text-sm font-bold">Operationalized &amp; Derived Variables ({recodes.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-border/60 p-0">
                {recodes.map((rule, idx) => (
                  <div key={rule.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div>
                      <span className="mr-2 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                        {rule.kind === "composite_score" ? `D${idx + 1}` : `R${idx + 1}`}
                      </span>
                      <span className="font-semibold text-foreground">{rule.name}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {rule.kind === "numeric_bins"
                        ? `Cutoffs: ${rule.bins.map((b) => b.label).join(", ")}`
                        : rule.kind === "category_map"
                        ? `Mapped from ${Object.keys(rule.mapping).length} categories`
                        : `${rule.method.toUpperCase()} across ${rule.sourceQuestionIds.length} items${
                            rule.reverseQuestionIds.length > 0 ? ` (${rule.reverseQuestionIds.length} reverse-coded)` : ""
                          }`}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
