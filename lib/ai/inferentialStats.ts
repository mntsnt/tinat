import {
  bivariateCorrelationAndRegression,
  chiSquarePValue,
  fisherExact2x2,
  kruskalWallisTest,
  mannWhitneyUTest,
  oneWayAnova,
  welchTTest,
} from "../biostatistics";

export interface StatsQuestionInput {
  id: string;
  order: number;
  text: string;
  type: string;
  relevant?: string | null;
}

export interface StatsResponseInput {
  id: string;
  answers: Array<{
    questionId: string;
    textValue: string | null;
    numberValue: number | null;
  }>;
}

export interface StatsStudyInput {
  title: string;
  questions: StatsQuestionInput[];
  responses: StatsResponseInput[];
}

export interface ComputedStatsSummary {
  totalTestsRun: number;
  testFamilies: string[];
  contextBlock: string;
}

const NUMERIC_TYPES = new Set(["NUMBER", "LINEAR_SCALE"]);
const CATEGORICAL_TYPES = new Set(["SINGLE_CHOICE", "YES_NO", "DROPDOWN"]);

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "does", "did", "what", "which", "who", "how", "why",
  "when", "where", "there", "their", "about", "into", "between", "across",
  "among", "different", "difference", "significant", "significantly",
  "correlated", "correlation", "associated", "association", "relationship",
  "compare", "comparison", "odds", "ratio", "test", "tests", "value", "pvalue",
  "study", "form", "data", "dataset", "survey", "responses", "participants",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function relevanceScore(promptTokens: Set<string>, textA: string, textB: string): number {
  if (promptTokens.size === 0) return 0;
  let score = 0;
  const tokensA = new Set(tokenize(textA));
  const tokensB = new Set(tokenize(textB));
  for (const token of promptTokens) {
    if (tokensA.has(token)) score += 2;
    if (tokensB.has(token)) score += 2;
  }
  return score;
}

function formatP(p: number): string {
  if (!Number.isFinite(p)) return "n/a";
  if (p < 0.001) return "< 0.001";
  return p.toFixed(4);
}

function shortLabel(text: string, maxLen = 64): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function extractNumeric(
  answer: { textValue: string | null; numberValue: number | null } | undefined
): number | null {
  if (!answer) return null;
  if (typeof answer.numberValue === "number" && Number.isFinite(answer.numberValue)) {
    return answer.numberValue;
  }
  if (answer.textValue && answer.textValue.trim() !== "") {
    const parsed = Number(answer.textValue.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function extractCategory(
  answer: { textValue: string | null; numberValue: number | null } | undefined
): string | null {
  if (!answer) return null;
  const raw = answer.textValue?.trim();
  if (!raw || raw.toLowerCase() === "prefer not to answer") return null;
  return raw;
}

function computeContingencyStats(
  pairs: Array<{ a: string; b: string }>
): {
  n: number;
  rows: string[];
  cols: string[];
  chiSq: number;
  df: number;
  chiP: number;
  cramersV: number;
  fisherP: number | null;
  orText: string | null;
  minExpected: number;
} | null {
  if (pairs.length < 4) return null;
  const rows = Array.from(new Set(pairs.map((p) => p.a))).sort();
  const cols = Array.from(new Set(pairs.map((p) => p.b))).sort();
  if (rows.length < 2 || cols.length < 2 || rows.length > 6 || cols.length > 6) return null;

  const counts = rows.map(() => cols.map(() => 0));
  const rowTotals = rows.map(() => 0);
  const colTotals = cols.map(() => 0);
  for (const p of pairs) {
    const r = rows.indexOf(p.a);
    const c = cols.indexOf(p.b);
    counts[r][c]++;
    rowTotals[r]++;
    colTotals[c]++;
  }

  const n = pairs.length;
  let chiSq = 0;
  let minExpected = Infinity;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols.length; c++) {
      const expected = (rowTotals[r] * colTotals[c]) / n;
      if (expected < minExpected) minExpected = expected;
      if (expected > 0) {
        chiSq += ((counts[r][c] - expected) ** 2) / expected;
      }
    }
  }

  const df = (rows.length - 1) * (cols.length - 1);
  const chiP = chiSquarePValue(chiSq, df);
  const k = Math.min(rows.length - 1, cols.length - 1);
  const cramersV = k > 0 ? Math.sqrt(chiSq / (n * k)) : 0;

  let fisherP: number | null = null;
  let orText: string | null = null;

  if (rows.length === 2 && cols.length === 2) {
    const a = counts[0][0];
    const b = counts[0][1];
    const c = counts[1][0];
    const d = counts[1][1];
    fisherP = fisherExact2x2(a, b, c, d);

    const hasZero = a === 0 || b === 0 || c === 0 || d === 0;
    const adjA = hasZero ? a + 0.5 : a;
    const adjB = hasZero ? b + 0.5 : b;
    const adjC = hasZero ? c + 0.5 : c;
    const adjD = hasZero ? d + 0.5 : d;
    const or = (adjA * adjD) / (adjB * adjC);
    const seLog = Math.sqrt(1 / adjA + 1 / adjB + 1 / adjC + 1 / adjD);
    const ciLow = Math.exp(Math.log(or) - 1.96 * seLog);
    const ciHigh = Math.exp(Math.log(or) + 1.96 * seLog);
    orText = `Crude OR (${rows[0]} vs ${rows[1]} for "${cols[0]}") = ${or.toFixed(2)} (95% CI: ${ciLow.toFixed(2)}–${ciHigh.toFixed(2)})${hasZero ? " [Haldane-Anscombe +0.5 correction]" : ""}`;
  }

  return { n, rows, cols, chiSq, df, chiP, cramersV, fisherP, orText, minExpected };
}

/**
 * Runs deterministic Tinat biostatistics tests on an attached Study or Form,
 * ranking candidate pairs by relevance to the researcher's question.
 */
export function runDeterministicAiStats(
  study: StatsStudyInput,
  userQuestion: string
): ComputedStatsSummary | null {
  if (study.responses.length < 4 || study.questions.length < 2) {
    return null;
  }

  const promptTokens = new Set(tokenize(userQuestion));
  const orderedQuestions = [...study.questions].sort((a, b) => a.order - b.order);

  // Index answers by response -> questionId
  const responseMaps = study.responses.map((resp) => {
    const map = new Map<string, { textValue: string | null; numberValue: number | null }>();
    for (const ans of resp.answers) {
      map.set(ans.questionId, { textValue: ans.textValue, numberValue: ans.numberValue });
    }
    return map;
  });

  const numericQs = orderedQuestions.filter((q) => NUMERIC_TYPES.has(q.type));
  const categoricalQs = orderedQuestions.filter((q) => CATEGORICAL_TYPES.has(q.type));

  type CandidateResult = {
    score: number;
    family: string;
    line: string;
  };

  const candidates: CandidateResult[] = [];

  // 1. Numeric × Categorical (Welch t-test / Mann-Whitney U or ANOVA / Kruskal-Wallis)
  for (const numQ of numericQs) {
    for (const catQ of categoricalQs) {
      const groupMap = new Map<string, number[]>();
      for (const rMap of responseMaps) {
        const y = extractNumeric(rMap.get(numQ.id));
        const g = extractCategory(rMap.get(catQ.id));
        if (y === null || g === null) continue;
        const list = groupMap.get(g) || [];
        list.push(y);
        groupMap.set(g, list);
      }

      const validGroups = Array.from(groupMap.entries())
        .map(([name, values]) => ({ name, values }))
        .filter((g) => g.values.length >= 2);
      if (validGroups.length < 2 || validGroups.length > 6) continue;

      const score = relevanceScore(promptTokens, numQ.text, catQ.text);
      const header = `Q${numQ.order + 1} ("${shortLabel(numQ.text)}") by Q${catQ.order + 1} ("${shortLabel(catQ.text)}")`;

      if (validGroups.length === 2) {
        const tRes = welchTTest(validGroups[0], validGroups[1]);
        const mwRes = mannWhitneyUTest(validGroups[0], validGroups[1]);
        if (tRes) {
          const ciPart = tRes.meanDiff
            ? `, 95% CI: [${tRes.meanDiff.ciLower.toFixed(2)}, ${tRes.meanDiff.ciUpper.toFixed(2)}]`
            : "";
          const mwPart = mwRes
            ? ` | Mann-Whitney U = ${mwRes.statistic.toFixed(1)}, p = ${formatP(mwRes.pValue)}, r = ${mwRes.effectSize.toFixed(2)}`
            : "";
          candidates.push({
            score: score + (tRes.significant ? 0.5 : 0),
            family: "Welch t-test / Mann-Whitney",
            line: `- ${header}: Welch t(${tRes.df}) = ${tRes.statistic.toFixed(2)}, p = ${formatP(tRes.pValue)}, Cohen's d = ${tRes.effectSize.toFixed(2)}${ciPart}${mwPart}. Groups: ${tRes.groups.map((g) => `${g.name} (n=${g.summary.n}, M=${g.summary.mean.toFixed(2)}, SD=${g.summary.sd.toFixed(2)}, Mdn=${g.summary.median.toFixed(2)})`).join("; ")}.`,
          });
        }
      } else {
        const aRes = oneWayAnova(validGroups);
        const kwRes = kruskalWallisTest(validGroups);
        if (aRes) {
          const kwPart = kwRes
            ? ` | Kruskal-Wallis H(${kwRes.df}) = ${kwRes.statistic.toFixed(2)}, p = ${formatP(kwRes.pValue)}, ε² = ${kwRes.effectSize.toFixed(2)}`
            : "";
          candidates.push({
            score: score + (aRes.significant ? 0.5 : 0),
            family: "ANOVA / Kruskal-Wallis",
            line: `- ${header}: One-way ANOVA F(${aRes.df}) = ${aRes.statistic.toFixed(2)}, p = ${formatP(aRes.pValue)}, ${aRes.effectSizeLabel} = ${aRes.effectSize.toFixed(2)}${kwPart}. Groups: ${aRes.groups.map((g) => `${g.name} (n=${g.summary.n}, M=${g.summary.mean.toFixed(2)}, SD=${g.summary.sd.toFixed(2)})`).join("; ")}.`,
          });
        }
      }
    }
  }

  // 2. Categorical × Categorical (Chi-square, Fisher exact, Crude OR for 2x2)
  for (let i = 0; i < categoricalQs.length; i++) {
    for (let j = i + 1; j < categoricalQs.length; j++) {
      const qA = categoricalQs[i];
      const qB = categoricalQs[j];
      const pairs: Array<{ a: string; b: string }> = [];
      for (const rMap of responseMaps) {
        const a = extractCategory(rMap.get(qA.id));
        const b = extractCategory(rMap.get(qB.id));
        if (a && b) pairs.push({ a, b });
      }
      const res = computeContingencyStats(pairs);
      if (!res) continue;

      const score = relevanceScore(promptTokens, qA.text, qB.text);
      const fisherPart = res.fisherP !== null ? ` | Fisher's exact p = ${formatP(res.fisherP)}` : "";
      const orPart = res.orText ? ` | ${res.orText}` : "";
      const sparseNote = res.minExpected < 5 ? " [Warning: expected cell < 5; prefer Fisher's exact]" : "";
      candidates.push({
        score: score + (res.chiP < 0.05 ? 0.5 : 0),
        family: res.fisherP !== null ? "Chi-square / Fisher / OR" : "Chi-square",
        line: `- Q${qA.order + 1} ("${shortLabel(qA.text)}") × Q${qB.order + 1} ("${shortLabel(qB.text)}") [n=${res.n}]: χ²(${res.df}) = ${res.chiSq.toFixed(2)}, p = ${formatP(res.chiP)}, Cramér's V = ${res.cramersV.toFixed(2)}${fisherPart}${orPart}.${sparseNote}`,
      });
    }
  }

  // 3. Numeric × Numeric (Pearson / Spearman correlation & simple regression)
  for (let i = 0; i < numericQs.length; i++) {
    for (let j = i + 1; j < numericQs.length; j++) {
      const qX = numericQs[i];
      const qY = numericQs[j];
      const xs: number[] = [];
      const ys: number[] = [];
      for (const rMap of responseMaps) {
        const x = extractNumeric(rMap.get(qX.id));
        const y = extractNumeric(rMap.get(qY.id));
        if (x !== null && y !== null) {
          xs.push(x);
          ys.push(y);
        }
      }
      const res = bivariateCorrelationAndRegression(xs, ys);
      if (!res) continue;

      const score = relevanceScore(promptTokens, qX.text, qY.text);
      candidates.push({
        score: score + (res.pearsonP < 0.05 ? 0.5 : 0),
        family: "Correlation / Regression",
        line: `- Q${qX.order + 1} ("${shortLabel(qX.text)}") vs Q${qY.order + 1} ("${shortLabel(qY.text)}") [n=${res.n}]: Pearson r = ${res.pearsonR.toFixed(2)} (95% CI: [${res.pearsonCiLower.toFixed(2)}, ${res.pearsonCiUpper.toFixed(2)}], p = ${formatP(res.pearsonP)}) | Spearman ρ = ${res.spearmanRho.toFixed(2)} (p = ${formatP(res.spearmanP)}) | OLS slope = ${res.slope.toFixed(3)}, R² = ${res.rSquared.toFixed(3)}.`,
      });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, 10);
  const families = Array.from(new Set(top.map((item) => item.family)));

  const contextBlock = [
    `VERIFIED DETERMINISTIC INFERENTIAL STATISTICS (Computed directly by Tinat's biostatistics engine — ${study.responses.length} total responses):`,
    "Quote these exact computed test statistics, p-values, confidence intervals, and effect sizes. Do NOT recompute or invent different p-values, CIs, or Odds Ratios.",
    "Always note small sample sizes, expected cell warnings, and cross-sectional association vs. causation.",
    "",
    ...top.map((item) => item.line),
  ].join("\n");

  return {
    totalTestsRun: top.length,
    testFamilies: families,
    contextBlock,
  };
}
