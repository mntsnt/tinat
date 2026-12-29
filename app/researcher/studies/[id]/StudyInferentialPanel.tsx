"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Check,
  GitCompare,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { useToast } from "@/app/components/ui/Toast";
import {
  bivariateCorrelationAndRegression,
  fitBinaryLogisticRegression,
  kruskalWallisTest,
  mannWhitneyUTest,
  oneWayAnova,
  welchTTest,
} from "@/lib/biostatistics";
import {
  AnalysisVariable,
  QuestionData,
  ResponseItem,
  resolveVariableCategoricalValue,
  resolveVariableNumericValue,
} from "./studyAnalysisHelpers";

interface StudyInferentialPanelProps {
  mode: "groups" | "regression";
  questions: QuestionData[];
  variables: AnalysisVariable[];
  filteredResponses: ResponseItem[];
}

function formatP(p: number): string {
  if (!Number.isFinite(p)) return "—";
  if (p < 0.0001) return "< 0.0001";
  return p.toFixed(4);
}

export function StudyInferentialPanel({
  mode,
  questions,
  variables,
  filteredResponses,
}: StudyInferentialPanelProps) {
  const { success: toastSuccess } = useToast();

  const numericVars = useMemo(() => variables.filter((v) => v.kind === "numeric"), [variables]);
  const categoricalVars = useMemo(
    () => variables.filter((v) => v.kind === "categorical" && (v.categories?.length || 0) >= 2),
    [variables]
  );

  // ── Mode 1: Group Comparisons ─────────────────────────────────────────────
  const [groupOutcomeId, setGroupOutcomeId] = useState<string>(numericVars[0]?.id || "");
  const [groupFactorId, setGroupFactorId] = useState<string>(categoricalVars[0]?.id || "");
  const [groupMethod, setGroupMethod] = useState<"parametric" | "nonparametric">("parametric");

  const activeOutcomeVar = numericVars.find((v) => v.id === groupOutcomeId) || numericVars[0] || null;
  const activeFactorVar = categoricalVars.find((v) => v.id === groupFactorId) || categoricalVars[0] || null;

  const groupComparison = useMemo(() => {
    if (!activeOutcomeVar || !activeFactorVar) return null;
    const buckets = new Map<string, number[]>();
    (activeFactorVar.categories || []).forEach((c) => buckets.set(c, []));

    filteredResponses.forEach((resp) => {
      const cat = resolveVariableCategoricalValue(resp, activeFactorVar, questions);
      const num = resolveVariableNumericValue(resp, activeOutcomeVar);
      if (cat && num !== null) {
        if (!buckets.has(cat)) buckets.set(cat, []);
        buckets.get(cat)!.push(num);
      }
    });

    const groups = Array.from(buckets.entries())
      .map(([name, values]) => ({ name, values }))
      .filter((g) => g.values.length > 0);

    if (groups.length < 2) return null;

    if (groups.length === 2) {
      return groupMethod === "parametric"
        ? welchTTest(groups[0], groups[1])
        : mannWhitneyUTest(groups[0], groups[1]);
    }
    return groupMethod === "parametric" ? oneWayAnova(groups) : kruskalWallisTest(groups);
  }, [activeOutcomeVar, activeFactorVar, filteredResponses, questions, groupMethod]);

  // ── Mode 2: Correlation & Regression ──────────────────────────────────────
  const [regSubTab, setRegSubTab] = useState<"correlation" | "logistic">("logistic");
  const [corrXId, setCorrXId] = useState<string>(numericVars[0]?.id || "");
  const [corrYId, setCorrYId] = useState<string>(numericVars[1]?.id || numericVars[0]?.id || "");

  const corrXVar = numericVars.find((v) => v.id === corrXId) || numericVars[0] || null;
  const corrYVar = numericVars.find((v) => v.id === corrYId) || numericVars[1] || numericVars[0] || null;

  const corrData = useMemo(() => {
    if (!corrXVar || !corrYVar || corrXVar.id === corrYVar.id) return null;
    const points: Array<{ x: number; y: number }> = [];
    filteredResponses.forEach((r) => {
      const x = resolveVariableNumericValue(r, corrXVar);
      const y = resolveVariableNumericValue(r, corrYVar);
      if (x !== null && y !== null) points.push({ x, y });
    });
    const stats = bivariateCorrelationAndRegression(
      points.map((p) => p.x),
      points.map((p) => p.y)
    );
    if (!stats) return null;
    return { points, stats };
  }, [corrXVar, corrYVar, filteredResponses]);

  // ── Logistic Regression State (Crude OR + Adjusted OR) ────────────────────
  const [outcomeVarId, setOutcomeVarId] = useState<string>(categoricalVars[0]?.id || "");
  const selectedOutcomeVar = categoricalVars.find((v) => v.id === outcomeVarId) || categoricalVars[0] || null;

  const outcomeCategories = useMemo(() => {
    if (!selectedOutcomeVar) return [];
    const seen = new Set<string>(selectedOutcomeVar.categories || []);
    filteredResponses.forEach((r) => {
      const val = resolveVariableCategoricalValue(r, selectedOutcomeVar, questions);
      if (val) seen.add(val);
    });
    return Array.from(seen);
  }, [selectedOutcomeVar, filteredResponses, questions]);

  const [eventCategory, setEventCategory] = useState<string>("");
  const activeEventCategory =
    eventCategory && outcomeCategories.includes(eventCategory)
      ? eventCategory
      : outcomeCategories[0] || "";

  const availablePredictors = useMemo(
    () =>
      variables.filter(
        (v) =>
          v.id !== selectedOutcomeVar?.id &&
          (v.kind === "numeric" || (v.kind === "categorical" && (v.categories?.length || 0) >= 2))
      ),
    [variables, selectedOutcomeVar]
  );

  const [selectedPredictorIds, setSelectedPredictorIds] = useState<string[]>([]);
  const activePredictorIds =
    selectedPredictorIds.length > 0
      ? selectedPredictorIds.filter((id) => availablePredictors.some((p) => p.id === id))
      : availablePredictors.slice(0, 2).map((p) => p.id);

  const [copiedOrTable, setCopiedOrTable] = useState(false);

  const logisticTable = useMemo(() => {
    if (!selectedOutcomeVar || !activeEventCategory || activePredictorIds.length === 0) {
      return null;
    }

    const predictors = activePredictorIds
      .map((id) => availablePredictors.find((p) => p.id === id))
      .filter((v): v is AnalysisVariable => Boolean(v));

    if (predictors.length === 0) return null;

    // Build complete-case rows for multivariable model + feature metadata
    type FeatureMeta = {
      termName: string;
      predictorId: string;
      referenceNote: string;
      extract: (r: ResponseItem) => number | null;
    };

    const features: FeatureMeta[] = [];
    predictors.forEach((pred) => {
      if (pred.kind === "numeric") {
        features.push({
          termName: `${pred.code}: ${pred.label.slice(0, 34)} (per 1 unit)`,
          predictorId: pred.id,
          referenceNote: "Continuous",
          extract: (r) => resolveVariableNumericValue(r, pred),
        });
      } else {
        const cats = Array.from(
          new Set([
            ...(pred.categories || []),
            ...filteredResponses
              .map((r) => resolveVariableCategoricalValue(r, pred, questions))
              .filter((x): x is string => Boolean(x)),
          ])
        );
        if (cats.length < 2) return;
        const refCat = cats[0];
        cats.slice(1).forEach((cat) => {
          features.push({
            termName: `${pred.code}: ${cat} vs ${refCat}`,
            predictorId: pred.id,
            referenceNote: `Ref: ${refCat}`,
            extract: (r) => {
              const v = resolveVariableCategoricalValue(r, pred, questions);
              if (!v) return null;
              return v === cat ? 1 : 0;
            },
          });
        });
      }
    });

    if (features.length === 0) return null;

    // Complete-case dataset for multivariable model
    const mvRows: number[][] = [];
    const mvOutcomes: number[] = [];

    filteredResponses.forEach((resp) => {
      const outVal = resolveVariableCategoricalValue(resp, selectedOutcomeVar, questions);
      if (!outVal) return;
      const y = outVal === activeEventCategory ? 1 : 0;
      const row = features.map((f) => f.extract(resp));
      if (row.some((v) => v === null)) return;
      mvRows.push(row as number[]);
      mvOutcomes.push(y);
    });

    const mvModel = fitBinaryLogisticRegression(
      mvRows,
      mvOutcomes,
      features.map((f) => f.termName)
    );

    // Univariable (Crude OR) models per predictor
    const crudeByTermName = new Map<
      string,
      { or: number; ciLo: number; ciHi: number; p: number; n: number }
    >();

    predictors.forEach((pred) => {
      const predFeatures = features.filter((f) => f.predictorId === pred.id);
      if (predFeatures.length === 0) return;
      const uvRows: number[][] = [];
      const uvY: number[] = [];
      filteredResponses.forEach((resp) => {
        const outVal = resolveVariableCategoricalValue(resp, selectedOutcomeVar, questions);
        if (!outVal) return;
        const row = predFeatures.map((f) => f.extract(resp));
        if (row.some((v) => v === null)) return;
        uvRows.push(row as number[]);
        uvY.push(outVal === activeEventCategory ? 1 : 0);
      });
      const uvModel = fitBinaryLogisticRegression(
        uvRows,
        uvY,
        predFeatures.map((f) => f.termName)
      );
      uvModel?.terms.forEach((t) => {
        crudeByTermName.set(t.name, {
          or: t.oddsRatio,
          ciLo: t.ciLower,
          ciHi: t.ciUpper,
          p: t.pValue,
          n: uvModel.n,
        });
      });
    });

    return {
      mvModel,
      crudeByTermName,
      rows: features.map((f, idx) => ({
        meta: f,
        crude: crudeByTermName.get(f.termName) || null,
        adjusted: mvModel?.terms[idx] || null,
      })),
    };
  }, [
    selectedOutcomeVar,
    activeEventCategory,
    activePredictorIds,
    availablePredictors,
    filteredResponses,
    questions,
  ]);

  if (mode === "groups") {
    return (
      <Card className="border-border shadow-xs">
        <CardHeader className="border-b border-border bg-muted/20 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
                  Group Comparison
                </Badge>
                <span className="text-xs text-muted-foreground">t-test, Mann-Whitney U, ANOVA &amp; Kruskal-Wallis</span>
              </div>
              <CardTitle className="text-lg font-bold">Compare Continuous Outcomes Across Subgroups</CardTitle>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeOutcomeVar?.id || ""}
                onChange={(e) => setGroupOutcomeId(e.target.value)}
                aria-label="Numeric outcome variable"
                className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground max-w-[230px]"
              >
                {numericVars.map((v) => (
                  <option key={v.id} value={v.id}>
                    Outcome ({v.code}): {v.label.slice(0, 30)}
                  </option>
                ))}
              </select>

              <select
                value={activeFactorVar?.id || ""}
                onChange={(e) => setGroupFactorId(e.target.value)}
                aria-label="Grouping factor variable"
                className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground max-w-[230px]"
              >
                {categoricalVars.map((v) => (
                  <option key={v.id} value={v.id}>
                    Group by ({v.code}): {v.label.slice(0, 30)}
                  </option>
                ))}
              </select>

              <div className="flex rounded-md border border-border bg-muted/50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setGroupMethod("parametric")}
                  className={`rounded-sm px-2.5 py-1 font-medium ${
                    groupMethod === "parametric" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                  }`}
                >
                  Parametric
                </button>
                <button
                  type="button"
                  onClick={() => setGroupMethod("nonparametric")}
                  className={`rounded-sm px-2.5 py-1 font-medium ${
                    groupMethod === "nonparametric" ? "bg-card text-foreground shadow-2xs" : "text-muted-foreground"
                  }`}
                >
                  Non-parametric
                </button>
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6 space-y-5">
          {numericVars.length === 0 || categoricalVars.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Group comparisons require at least one numeric/Likert question and one categorical question (or recoded group variable).
            </div>
          ) : !groupComparison ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Not enough observations in at least two subgroups to run the selected test.
            </div>
          ) : (
            <>
              <div
                className={`p-4 rounded-md border flex items-start gap-3 ${
                  groupComparison.significant
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200"
                    : "bg-muted/30 border-border text-foreground"
                }`}
              >
                {groupComparison.significant ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{groupComparison.testName}</span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {groupComparison.statisticLabel} = {groupComparison.statistic.toFixed(3)}
                      {groupComparison.df !== undefined ? ` (df: ${groupComparison.df})` : ""}
                      , p = {formatP(groupComparison.pValue)}
                    </Badge>
                    <Badge variant="secondary" className="font-mono text-xs">
                      {groupComparison.effectSizeLabel} = {groupComparison.effectSize.toFixed(3)}
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">{groupComparison.interpretation}</p>
                  {groupComparison.meanDiff && (
                    <p className="text-xs font-mono opacity-80">
                      Mean Difference: {groupComparison.meanDiff.diff.toFixed(2)} [95% CI:{" "}
                      {groupComparison.meanDiff.ciLower.toFixed(2)} to{" "}
                      {groupComparison.meanDiff.ciUpper.toFixed(2)}]
                    </p>
                  )}
                  {groupComparison.warnings.map((w, idx) => (
                    <p key={idx} className="text-[11px] text-amber-700 dark:text-amber-300">
                      Note: {w}
                    </p>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-border">
                <table className="w-full text-xs sm:text-sm text-left border-collapse">
                  <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="p-3">Subgroup</th>
                      <th className="p-3 font-mono">n</th>
                      <th className="p-3 font-mono">Mean ± SD</th>
                      <th className="p-3 font-mono">Median [IQR]</th>
                      <th className="p-3 font-mono">Min – Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {groupComparison.groups.map((g) => (
                      <tr key={g.name} className="hover:bg-muted/20">
                        <td className="p-3 font-semibold text-foreground">{g.name}</td>
                        <td className="p-3 font-mono">{g.summary.n}</td>
                        <td className="p-3 font-mono">
                          {g.summary.mean.toFixed(2)} ± {g.summary.sd.toFixed(2)}
                        </td>
                        <td className="p-3 font-mono">
                          {g.summary.median.toFixed(2)} [{g.summary.q1.toFixed(1)}–{g.summary.q3.toFixed(1)}]
                        </td>
                        <td className="p-3 font-mono text-muted-foreground">
                          {g.summary.min} – {g.summary.max}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    );
  }

  // ── Mode === "regression" ─────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-card p-3">
        <button
          type="button"
          onClick={() => setRegSubTab("logistic")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            regSubTab === "logistic"
              ? "bg-emerald-600 text-white"
              : "border border-border bg-background text-muted-foreground hover:text-foreground"
          }`}
        >
          <GitCompare className="h-3.5 w-3.5" />
          Logistic Regression (Crude &amp; Adjusted OR)
        </button>
        <button
          type="button"
          onClick={() => setRegSubTab("correlation")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            regSubTab === "correlation"
              ? "bg-emerald-600 text-white"
              : "border border-border bg-background text-muted-foreground hover:text-foreground"
          }`}
        >
          <TrendingUp className="h-3.5 w-3.5" />
          Correlation &amp; Linear Regression
        </button>
      </div>

      {regSubTab === "logistic" ? (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
                    Multivariable Modeling
                  </Badge>
                  <span className="text-xs text-muted-foreground">Univariable COR &amp; Multivariable AOR</span>
                </div>
                <CardTitle className="text-lg font-bold">
                  Binary Logistic Regression Workbench
                </CardTitle>
              </div>

              {logisticTable && logisticTable.rows.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={async () => {
                    const lines = [
                      ["Variable / Level", "Crude OR (95% CI)", "Crude p", "Adjusted OR (95% CI)", "Adjusted p"].join("\t"),
                      ...logisticTable.rows.map((r) =>
                        [
                          r.meta.termName,
                          r.crude ? `${r.crude.or.toFixed(2)} (${r.crude.ciLo.toFixed(2)}–${r.crude.ciHi.toFixed(2)})` : "—",
                          r.crude ? formatP(r.crude.p) : "—",
                          r.adjusted ? `${r.adjusted.oddsRatio.toFixed(2)} (${r.adjusted.ciLower.toFixed(2)}–${r.adjusted.ciUpper.toFixed(2)})` : "—",
                          r.adjusted ? formatP(r.adjusted.pValue) : "—",
                        ].join("\t")
                      ),
                    ];
                    await navigator.clipboard.writeText(lines.join("\n"));
                    setCopiedOrTable(true);
                    toastSuccess("Regression table copied", "Ready to paste into your thesis or manuscript.");
                    setTimeout(() => setCopiedOrTable(false), 2500);
                  }}
                >
                  {copiedOrTable ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy OR Table
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="pt-5 space-y-5">
            {categoricalVars.length === 0 || availablePredictors.length === 0 ? (
              <div className="py-10 text-center text-sm text-muted-foreground">
                Logistic regression requires at least one categorical outcome and one predictor variable.
              </div>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2 rounded-md border border-border bg-muted/20 p-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-foreground block">
                      1. Dependent Outcome Variable
                    </label>
                    <select
                      value={selectedOutcomeVar?.id || ""}
                      onChange={(e) => {
                        setOutcomeVarId(e.target.value);
                        setEventCategory("");
                      }}
                      className="w-full rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium"
                    >
                      {categoricalVars.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.code}: {v.label.slice(0, 48)}
                        </option>
                      ))}
                    </select>

                    <label className="text-xs font-semibold text-foreground block pt-1">
                      Target Case / Event Category (y = 1 vs All Others)
                    </label>
                    <select
                      value={activeEventCategory}
                      onChange={(e) => setEventCategory(e.target.value)}
                      className="w-full rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium"
                    >
                      {outcomeCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          Event: &ldquo;{cat}&rdquo;
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-foreground block">
                      2. Covariates / Predictors (select 1 or more)
                    </label>
                    <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-md border border-border bg-card p-2.5">
                      {availablePredictors.map((pred) => {
                        const checked = activePredictorIds.includes(pred.id);
                        return (
                          <label key={pred.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedPredictorIds([...activePredictorIds, pred.id]);
                                } else {
                                  setSelectedPredictorIds(activePredictorIds.filter((id) => id !== pred.id));
                                }
                              }}
                              className="rounded accent-emerald-600"
                            />
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
                              {pred.code}
                            </span>
                            <span className="truncate text-foreground">{pred.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {!logisticTable || !logisticTable.mvModel ? (
                  <div className="py-8 text-center text-sm text-muted-foreground rounded-md border border-dashed border-border">
                    Insufficient complete-case observations or zero variation in the selected outcome (&ldquo;{activeEventCategory}&rdquo;) to fit the model (needs ≥ 6 rows with both events and non-events).
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline" className="font-mono">
                        Complete-Case N = {logisticTable.mvModel.n} (Events = {logisticTable.mvModel.events})
                      </Badge>
                      <Badge variant="outline" className="font-mono">
                        Nagelkerke R² = {(logisticTable.mvModel.nagelkerkeR2 * 100).toFixed(1)}%
                      </Badge>
                      <Badge variant="outline" className="font-mono">
                        McFadden R² = {(logisticTable.mvModel.mcfaddenR2 * 100).toFixed(1)}%
                      </Badge>
                    </div>

                    {logisticTable.mvModel.warnings.map((w, i) => (
                      <div key={i} className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                        {w}
                      </div>
                    ))}

                    <div className="overflow-x-auto rounded-md border border-border">
                      <table className="w-full text-xs sm:text-sm text-left border-collapse">
                        <thead className="bg-muted/50 border-b border-border text-[11px] uppercase text-muted-foreground">
                          <tr>
                            <th className="p-3">Predictor Term</th>
                            <th className="p-3 font-mono">Crude OR (95% CI)</th>
                            <th className="p-3 font-mono">Crude p</th>
                            <th className="p-3 font-mono">Adjusted OR (95% CI)</th>
                            <th className="p-3 font-mono">Adjusted p</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/60">
                          {logisticTable.rows.map(({ meta, crude, adjusted }) => (
                            <tr key={meta.termName} className="hover:bg-muted/20">
                              <td className="p-3">
                                <span className="font-medium text-foreground">{meta.termName}</span>
                                <span className="block text-[10px] text-muted-foreground">{meta.referenceNote}</span>
                              </td>
                              <td className="p-3 font-mono text-xs">
                                {crude ? (
                                  <>
                                    <span>{`${crude.or.toFixed(2)} (${crude.ciLo.toFixed(2)}–${crude.ciHi.toFixed(2)})`}</span>
                                    {logisticTable.mvModel && crude.n !== logisticTable.mvModel.n && (
                                      <span className="block text-[10px] font-sans text-muted-foreground">
                                        n = {crude.n}
                                      </span>
                                    )}
                                  </>
                                ) : "—"}
                              </td>
                              <td className="p-3 font-mono text-xs">
                                {crude ? (
                                  <span className={crude.p < 0.05 ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                                    {formatP(crude.p)}
                                  </span>
                                ) : "—"}
                              </td>
                              <td className="p-3 font-mono text-xs font-semibold">
                                {adjusted
                                  ? `${adjusted.oddsRatio.toFixed(2)} (${adjusted.ciLower.toFixed(2)}–${adjusted.ciUpper.toFixed(2)})`
                                  : "—"}
                              </td>
                              <td className="p-3 font-mono text-xs">
                                {adjusted ? (
                                  <span className={adjusted.pValue < 0.05 ? "font-bold text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"}>
                                    {formatP(adjusted.pValue)}
                                  </span>
                                ) : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-border shadow-xs">
          <CardHeader className="border-b border-border bg-muted/20 pb-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <Badge className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-xs">
                    Bivariate Linear Model
                  </Badge>
                  <span className="text-xs text-muted-foreground">Pearson r, Spearman ρ &amp; Simple Linear Regression</span>
                </div>
                <CardTitle className="text-lg font-bold">Correlation &amp; Scatter Plot</CardTitle>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={corrXVar?.id || ""}
                  onChange={(e) => setCorrXId(e.target.value)}
                  aria-label="X variable"
                  className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium max-w-[220px]"
                >
                  {numericVars.map((v) => (
                    <option key={v.id} value={v.id}>
                      X ({v.code}): {v.label.slice(0, 28)}
                    </option>
                  ))}
                </select>
                <select
                  value={corrYVar?.id || ""}
                  onChange={(e) => setCorrYId(e.target.value)}
                  aria-label="Y variable"
                  className="rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium max-w-[220px]"
                >
                  {numericVars.map((v) => (
                    <option key={v.id} value={v.id}>
                      Y ({v.code}): {v.label.slice(0, 28)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-6 space-y-5">
            {numericVars.length < 2 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Correlation analysis requires at least two numeric or Likert scale questions.
              </div>
            ) : !corrData ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                Select two distinct numeric variables with at least 3 paired observations.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Pearson r</span>
                    <div className="text-xl font-bold font-mono mt-0.5">{corrData.stats.pearsonR.toFixed(3)}</div>
                    <span className="block text-[11px] text-muted-foreground">p = {formatP(corrData.stats.pearsonP)}</span>
                    <span className="block text-[10px] font-mono text-muted-foreground">
                      95% CI [{corrData.stats.pearsonCiLower.toFixed(2)}, {corrData.stats.pearsonCiUpper.toFixed(2)}]
                    </span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Spearman ρ</span>
                    <div className="text-xl font-bold font-mono mt-0.5">{corrData.stats.spearmanRho.toFixed(3)}</div>
                    <span className="text-[11px] text-muted-foreground">p = {formatP(corrData.stats.spearmanP)}</span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Variance Explained (R²)</span>
                    <div className="text-xl font-bold font-mono mt-0.5">{(corrData.stats.rSquared * 100).toFixed(1)}%</div>
                    <span className="text-[11px] text-muted-foreground">Paired N = {corrData.stats.n}</span>
                  </div>
                  <div className="rounded-md border border-border bg-muted/20 p-3">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">Regression Equation</span>
                    <div className="text-sm font-bold font-mono mt-1">
                      ŷ = {corrData.stats.slope.toFixed(2)}x {corrData.stats.intercept >= 0 ? "+" : "-"}{" "}
                      {Math.abs(corrData.stats.intercept).toFixed(2)}
                    </div>
                    <span className="block text-[11px] text-muted-foreground">
                      Slope p = {formatP(corrData.stats.regressionP)}
                    </span>
                  </div>
                </div>

                {/* Scatter Plot SVG */}
                {(() => {
                  const xs = corrData.points.map((p) => p.x);
                  const ys = corrData.points.map((p) => p.y);
                  const minX = Math.min(...xs);
                  const maxX = Math.max(...xs);
                  const minY = Math.min(...ys);
                  const maxY = Math.max(...ys);
                  const rx = maxX - minX || 1;
                  const ry = maxY - minY || 1;
                  const mapX = (x: number) => 52 + ((x - minX) / rx) * 510;
                  const mapY = (y: number) => 210 - ((y - minY) / ry) * 180;
                  const y1 = corrData.stats.slope * minX + corrData.stats.intercept;
                  const y2 = corrData.stats.slope * maxX + corrData.stats.intercept;

                  return (
                    <div className="rounded-md border border-border bg-card p-4">
                      <svg viewBox="0 0 600 245" className="h-60 w-full text-muted-foreground">
                        <line x1="52" y1="210" x2="562" y2="210" stroke="currentColor" strokeOpacity="0.3" />
                        <line x1="52" y1="30" x2="52" y2="210" stroke="currentColor" strokeOpacity="0.3" />
                        <line
                          x1={mapX(minX)}
                          y1={Math.max(20, Math.min(220, mapY(y1)))}
                          x2={mapX(maxX)}
                          y2={Math.max(20, Math.min(220, mapY(y2)))}
                          stroke="#10b981"
                          strokeWidth="2.5"
                          strokeDasharray="4 4"
                        />
                        {corrData.points.map((pt, i) => (
                          <circle
                            key={i}
                            cx={mapX(pt.x)}
                            cy={mapY(pt.y)}
                            r="4.5"
                            fill="#059669"
                            fillOpacity="0.72"
                          >
                            <title>{`(${pt.x}, ${pt.y})`}</title>
                          </circle>
                        ))}
                        <text x="52" y="232" fontSize="10" fill="currentColor">{minX}</text>
                        <text x="562" y="232" textAnchor="end" fontSize="10" fill="currentColor">{maxX}</text>
                        <text x="44" y="210" textAnchor="end" fontSize="10" fill="currentColor">{minY}</text>
                        <text x="44" y="34" textAnchor="end" fontSize="10" fill="currentColor">{maxY}</text>
                      </svg>
                      <p className="mt-2 text-xs text-muted-foreground">{corrData.stats.interpretation}</p>
                    </div>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
