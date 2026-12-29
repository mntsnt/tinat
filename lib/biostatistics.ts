/**
 * Deterministic Medical & Public Health Biostatistics Engine
 *
 * Implements exact distribution CDFs, two-tailed p-values, confidence intervals,
 * parametric & non-parametric group comparisons, Fisher's exact test,
 * correlation, linear regression, and IRLS binary logistic regression (Crude & Adjusted OR).
 */

export interface DescriptiveSummary {
  n: number;
  mean: number;
  sd: number;
  median: number;
  q1: number;
  q3: number;
  iqr: number;
  min: number;
  max: number;
}

export interface GroupTestResult {
  testName: string;
  statisticLabel: string;
  statistic: number;
  df?: number | string;
  pValue: number;
  significant: boolean;
  effectSizeLabel: string;
  effectSize: number;
  meanDiff?: { diff: number; ciLower: number; ciUpper: number };
  groups: Array<{ name: string; summary: DescriptiveSummary }>;
  interpretation: string;
  warnings: string[];
}

export interface CorrelationRegressionResult {
  n: number;
  pearsonR: number;
  pearsonP: number;
  pearsonCiLower: number;
  pearsonCiUpper: number;
  spearmanRho: number;
  spearmanP: number;
  slope: number;
  intercept: number;
  rSquared: number;
  regressionP: number;
  interpretation: string;
}

export interface LogisticTermResult {
  name: string;
  beta: number;
  se: number;
  waldChi2: number;
  pValue: number;
  oddsRatio: number;
  ciLower: number;
  ciUpper: number;
}

export interface LogisticModelResult {
  n: number;
  events: number;
  converged: boolean;
  mcfaddenR2: number;
  nagelkerkeR2: number;
  terms: LogisticTermResult[];
  warnings: string[];
}

// ---------------------------------------------------------------------------
// Core Special Functions & Distribution CDFs
// ---------------------------------------------------------------------------

const LANCZOS_COEFFS = [
  0.99999999999980993,
  676.5203681218851,
  -1259.1392167224028,
  771.32342877765313,
  -176.61502916214059,
  12.507343278686905,
  -0.13857109526572012,
  9.9843695780195716e-6,
  1.5056327351493116e-7,
];

export function logGamma(z: number): number {
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const shifted = z - 1;
  let x = LANCZOS_COEFFS[0];
  for (let i = 1; i < LANCZOS_COEFFS.length; i++) {
    x += LANCZOS_COEFFS[i] / (shifted + i);
  }
  const t = shifted + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(x);
}

export function normalCdf(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + p * absX);
  const y =
    1 -
    (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

function betaContinuedFraction(x: number, a: number, b: number): number {
  const maxIter = 200;
  const eps = 3e-14;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const delta = d * c;
    h *= delta;
    if (Math.abs(delta - 1) < eps) break;
  }
  return h;
}

export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(x, a, b)) / a;
  }
  return 1 - (bt * betaContinuedFraction(1 - x, b, a)) / b;
}

/** Upper incomplete gamma Q(a, x) = 1 - P(a, x) */
export function regularizedGammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (a <= 0) return 0;
  const eps = 3e-14;
  const fpMin = 1e-30;

  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * eps) {
        return Math.max(0, Math.min(1, 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a))));
      }
    }
    return 1;
  }

  let b = x + 1 - a;
  let c = 1 / fpMin;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = b + an / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return Math.max(0, Math.min(1, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
}

export function tPValue(absT: number, df: number): number {
  if (!Number.isFinite(absT) || df <= 0) return 1;
  if (absT === 0) return 1;
  const x = df / (df + absT * absT);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(x, df / 2, 0.5)));
}

export function fPValue(f: number, df1: number, df2: number): number {
  if (!Number.isFinite(f) || f <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * f);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(x, df2 / 2, df1 / 2)));
}

export function chiSquarePValue(chiSq: number, df: number): number {
  if (!Number.isFinite(chiSq) || chiSq <= 0 || df <= 0) return 1;
  return regularizedGammaQ(df / 2, chiSq / 2);
}

export function tCritical95(df: number): number {
  if (!Number.isFinite(df) || df <= 0) return 1.96;
  let lo = 1.5;
  let hi = 20;
  for (let i = 0; i < 45; i++) {
    const mid = (lo + hi) / 2;
    if (tPValue(mid, df) > 0.05) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ---------------------------------------------------------------------------
// Descriptive & Contingency Utilities
// ---------------------------------------------------------------------------

export function summarizeNumeric(values: number[]): DescriptiveSummary {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const n = clean.length;
  if (n === 0) {
    return { n: 0, mean: 0, sd: 0, median: 0, q1: 0, q3: 0, iqr: 0, min: 0, max: 0 };
  }
  const meanVal = clean.reduce((s, v) => s + v, 0) / n;
  const variance =
    n > 1 ? clean.reduce((s, v) => s + (v - meanVal) ** 2, 0) / (n - 1) : 0;
  const quantile = (q: number) => {
    const pos = (n - 1) * q;
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return lo === hi ? clean[lo] : clean[lo] + (clean[hi] - clean[lo]) * (pos - lo);
  };
  const q1 = quantile(0.25);
  const med = quantile(0.5);
  const q3 = quantile(0.75);
  return {
    n,
    mean: meanVal,
    sd: Math.sqrt(variance),
    median: med,
    q1,
    q3,
    iqr: q3 - q1,
    min: clean[0],
    max: clean[n - 1],
  };
}

/** Exact two-sided Fisher's test for a 2x2 table */
export function fisherExact2x2(a: number, b: number, c: number, d: number): number {
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const n = r1 + r2;
  if (n <= 0) return 1;

  const logFact = (k: number) => logGamma(k + 1);
  const hyperProb = (x: number) => {
    const xb = r1 - x;
    const xc = c1 - x;
    const xd = r2 - xc;
    return Math.exp(
      logFact(r1) +
        logFact(r2) +
        logFact(c1) +
        logFact(n - c1) -
        logFact(n) -
        logFact(x) -
        logFact(xb) -
        logFact(xc) -
        logFact(xd)
    );
  };

  const pObs = hyperProb(a);
  const minA = Math.max(0, c1 - r2);
  const maxA = Math.min(r1, c1);
  let pTotal = 0;
  for (let x = minA; x <= maxA; x++) {
    const px = hyperProb(x);
    if (px <= pObs * (1 + 1e-9)) {
      pTotal += px;
    }
  }
  return Math.max(0, Math.min(1, pTotal));
}

// ---------------------------------------------------------------------------
// Group Comparisons (Welch t-test, Mann-Whitney U, One-way ANOVA, Kruskal-Wallis)
// ---------------------------------------------------------------------------

function averageRanks(values: number[]): { ranks: number[]; tieSum: number } {
  const indexed = values.map((v, idx) => ({ v, idx })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(values.length);
  let tieSum = 0;
  let i = 0;
  while (i < indexed.length) {
    let j = i + 1;
    while (j < indexed.length && indexed[j].v === indexed[i].v) j++;
    const count = j - i;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    if (count > 1) {
      tieSum += count ** 3 - count;
    }
    i = j;
  }
  return { ranks, tieSum };
}

export function welchTTest(
  groupA: { name: string; values: number[] },
  groupB: { name: string; values: number[] }
): GroupTestResult | null {
  const s1 = summarizeNumeric(groupA.values);
  const s2 = summarizeNumeric(groupB.values);
  if (s1.n < 2 || s2.n < 2) return null;

  const v1 = (s1.sd ** 2) / s1.n;
  const v2 = (s2.sd ** 2) / s2.n;
  const se = Math.sqrt(v1 + v2);
  const warnings: string[] = [];
  if (s1.n < 15 || s2.n < 15) {
    warnings.push("Small group size (n < 15); verify normality or check Mann-Whitney U.");
  }

  const diff = s1.mean - s2.mean;
  if (se === 0) {
    return {
      testName: "Welch's Independent t-test",
      statisticLabel: "t",
      statistic: 0,
      df: s1.n + s2.n - 2,
      pValue: 1,
      significant: false,
      effectSizeLabel: "Cohen's d",
      effectSize: 0,
      meanDiff: { diff, ciLower: diff, ciUpper: diff },
      groups: [
        { name: groupA.name, summary: s1 },
        { name: groupB.name, summary: s2 },
      ],
      interpretation: "Both groups have zero within-group variance; no difference could be separated.",
      warnings: [...warnings, "Standard error is zero because all values within each group are identical."],
    };
  }

  const t = diff / se;
  const df = ((v1 + v2) ** 2) / ((v1 ** 2) / (s1.n - 1) + (v2 ** 2) / (s2.n - 1));
  const pValue = tPValue(Math.abs(t), df);
  const tCrit = tCritical95(df);
  const pooledSd = Math.sqrt(
    (((s1.n - 1) * s1.sd ** 2) + ((s2.n - 1) * s2.sd ** 2)) / (s1.n + s2.n - 2)
  );
  const cohensD = pooledSd > 0 ? diff / pooledSd : 0;

  return {
    testName: "Welch's Independent t-test",
    statisticLabel: "t",
    statistic: t,
    df: Number(df.toFixed(2)),
    pValue,
    significant: pValue < 0.05,
    effectSizeLabel: "Cohen's d",
    effectSize: cohensD,
    meanDiff: {
      diff,
      ciLower: diff - tCrit * se,
      ciUpper: diff + tCrit * se,
    },
    groups: [
      { name: groupA.name, summary: s1 },
      { name: groupB.name, summary: s2 },
    ],
    interpretation:
      pValue < 0.05
        ? `Significant difference between "${groupA.name}" (M=${s1.mean.toFixed(2)}, SD=${s1.sd.toFixed(2)}) and "${groupB.name}" (M=${s2.mean.toFixed(2)}, SD=${s2.sd.toFixed(2)}), t(${df.toFixed(1)}) = ${t.toFixed(2)}, p = ${pValue < 0.001 ? "< 0.001" : pValue.toFixed(4)}.`
        : `No statistically significant difference between "${groupA.name}" (M=${s1.mean.toFixed(2)}) and "${groupB.name}" (M=${s2.mean.toFixed(2)}), t(${df.toFixed(1)}) = ${t.toFixed(2)}, p = ${pValue.toFixed(4)}.`,
    warnings,
  };
}

export function mannWhitneyUTest(
  groupA: { name: string; values: number[] },
  groupB: { name: string; values: number[] }
): GroupTestResult | null {
  const s1 = summarizeNumeric(groupA.values);
  const s2 = summarizeNumeric(groupB.values);
  if (s1.n < 1 || s2.n < 1) return null;

  const combined = [...groupA.values.filter(Number.isFinite), ...groupB.values.filter(Number.isFinite)];
  const { ranks, tieSum } = averageRanks(combined);
  const r1 = ranks.slice(0, s1.n).reduce((s, r) => s + r, 0);
  const u1 = r1 - (s1.n * (s1.n + 1)) / 2;
  const u2 = s1.n * s2.n - u1;
  const uMin = Math.min(u1, u2);
  const nTotal = s1.n + s2.n;
  const mu = (s1.n * s2.n) / 2;
  const tieCorrection = nTotal > 1 ? tieSum / (nTotal * (nTotal - 1)) : 0;
  const sigma = Math.sqrt(((s1.n * s2.n) / 12) * ((nTotal + 1) - tieCorrection));
  const z = sigma > 0 ? (u1 - mu) / sigma : 0;
  const pValue = sigma > 0 ? Math.min(1, 2 * (1 - normalCdf(Math.abs(z)))) : 1;
  const rankBiserial = 1 - (2 * uMin) / (s1.n * s2.n);

  return {
    testName: "Mann-Whitney U test (Non-parametric)",
    statisticLabel: "U",
    statistic: uMin,
    df: `z = ${z.toFixed(2)}`,
    pValue,
    significant: pValue < 0.05,
    effectSizeLabel: "Rank-biserial r",
    effectSize: rankBiserial,
    groups: [
      { name: groupA.name, summary: s1 },
      { name: groupB.name, summary: s2 },
    ],
    interpretation:
      pValue < 0.05
        ? `Significant rank difference between "${groupA.name}" (Median=${s1.median.toFixed(2)}, IQR=${s1.iqr.toFixed(2)}) and "${groupB.name}" (Median=${s2.median.toFixed(2)}, IQR=${s2.iqr.toFixed(2)}), U = ${uMin.toFixed(1)}, p = ${pValue < 0.001 ? "< 0.001" : pValue.toFixed(4)}.`
        : `No statistically significant difference in distributions between "${groupA.name}" (Median=${s1.median.toFixed(2)}) and "${groupB.name}" (Median=${s2.median.toFixed(2)}), U = ${uMin.toFixed(1)}, p = ${pValue.toFixed(4)}.`,
    warnings:
      s1.n + s2.n < 10
        ? ["Very small combined sample (N < 10); normal approximation p-value is approximate."]
        : [],
  };
}

export function oneWayAnova(
  groups: Array<{ name: string; values: number[] }>
): GroupTestResult | null {
  const validGroups = groups
    .map((g) => ({ name: g.name, values: g.values.filter(Number.isFinite) }))
    .filter((g) => g.values.length >= 2);
  if (validGroups.length < 2) return null;

  const summaries = validGroups.map((g) => ({
    name: g.name,
    summary: summarizeNumeric(g.values),
  }));
  const allValues = validGroups.flatMap((g) => g.values);
  const grandMean = allValues.reduce((s, v) => s + v, 0) / allValues.length;

  let ssBetween = 0;
  let ssWithin = 0;
  validGroups.forEach((g, idx) => {
    const m = summaries[idx].summary.mean;
    ssBetween += g.values.length * (m - grandMean) ** 2;
    g.values.forEach((v) => {
      ssWithin += (v - m) ** 2;
    });
  });

  const df1 = validGroups.length - 1;
  const df2 = allValues.length - validGroups.length;
  if (df2 <= 0) return null;

  const msBetween = ssBetween / df1;
  const msWithin = ssWithin / df2;
  const f = msWithin > 0 ? msBetween / msWithin : (ssBetween > 0 ? Number.POSITIVE_INFINITY : 0);
  const pValue = msWithin > 0
    ? fPValue(f, df1, df2)
    : ssBetween > 0 ? 0 : 1;
  const ssTotal = ssBetween + ssWithin;
  const etaSq = ssTotal > 0 ? ssBetween / ssTotal : 0;

  return {
    testName: "One-Way ANOVA",
    statisticLabel: "F",
    statistic: f,
    df: `${df1}, ${df2}`,
    pValue,
    significant: pValue < 0.05,
    effectSizeLabel: "Eta-squared (η²)",
    effectSize: etaSq,
    groups: summaries,
    interpretation:
      pValue < 0.05
        ? `At least one group mean differs significantly across the ${validGroups.length} groups, F(${df1}, ${df2}) = ${f.toFixed(2)}, p = ${pValue < 0.001 ? "< 0.001" : pValue.toFixed(4)}, η² = ${etaSq.toFixed(3)}.`
        : `No statistically significant difference across the ${validGroups.length} group means, F(${df1}, ${df2}) = ${f.toFixed(2)}, p = ${pValue.toFixed(4)}.`,
    warnings: summaries.some((g) => g.summary.n < 10)
      ? ["One or more subgroups has n < 10; consider verifying with Kruskal-Wallis H test."]
      : [],
  };
}

export function kruskalWallisTest(
  groups: Array<{ name: string; values: number[] }>
): GroupTestResult | null {
  const validGroups = groups
    .map((g) => ({ name: g.name, values: g.values.filter(Number.isFinite) }))
    .filter((g) => g.values.length >= 1);
  if (validGroups.length < 2) return null;

  const allValues = validGroups.flatMap((g) => g.values);
  const nTotal = allValues.length;
  if (nTotal < 3) return null;

  const { ranks, tieSum } = averageRanks(allValues);
  let cursor = 0;
  let sumR2OverN = 0;
  const summaries = validGroups.map((g) => {
    const groupRanks = ranks.slice(cursor, cursor + g.values.length);
    cursor += g.values.length;
    const rankSum = groupRanks.reduce((s, r) => s + r, 0);
    sumR2OverN += (rankSum ** 2) / g.values.length;
    return { name: g.name, summary: summarizeNumeric(g.values) };
  });

  const hRaw = (12 / (nTotal * (nTotal + 1))) * sumR2OverN - 3 * (nTotal + 1);
  const tieDenom = 1 - tieSum / (nTotal ** 3 - nTotal);
  const h = tieDenom > 0 ? hRaw / tieDenom : hRaw;
  const df = validGroups.length - 1;
  const pValue = chiSquarePValue(h, df);
  const epsilonSq = nTotal > validGroups.length ? (h - df) / (nTotal - validGroups.length) : 0;

  return {
    testName: "Kruskal-Wallis H test (Non-parametric)",
    statisticLabel: "H",
    statistic: h,
    df,
    pValue,
    significant: pValue < 0.05,
    effectSizeLabel: "Epsilon-squared (ε²)",
    effectSize: Math.max(0, epsilonSq),
    groups: summaries,
    interpretation:
      pValue < 0.05
        ? `Significant distributional difference across the ${validGroups.length} groups, H(${df}) = ${h.toFixed(2)}, p = ${pValue < 0.001 ? "< 0.001" : pValue.toFixed(4)}.`
        : `No statistically significant distributional difference across the ${validGroups.length} groups, H(${df}) = ${h.toFixed(2)}, p = ${pValue.toFixed(4)}.`,
    warnings: [],
  };
}

// ---------------------------------------------------------------------------
// Bivariate Correlation & Simple Linear Regression
// ---------------------------------------------------------------------------

export function bivariateCorrelationAndRegression(
  xs: number[],
  ys: number[]
): CorrelationRegressionResult | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const pairs = xs
    .map((x, i) => ({ x, y: ys[i] }))
    .filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
  const n = pairs.length;
  if (n < 3) return null;

  const meanX = pairs.reduce((s, p) => s + p.x, 0) / n;
  const meanY = pairs.reduce((s, p) => s + p.y, 0) / n;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  pairs.forEach(({ x, y }) => {
    const dx = x - meanX;
    const dy = y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  });

  if (sxx === 0 || syy === 0) return null;

  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const tR = Math.abs(r) >= 0.999999 ? 1e6 : (r * Math.sqrt(n - 2)) / Math.sqrt(1 - r * r);
  const pR = tPValue(Math.abs(tR), n - 2);

  // Fisher z 95% CI
  const clampedR = Math.max(-0.9999, Math.min(0.9999, r));
  const z = 0.5 * Math.log((1 + clampedR) / (1 - clampedR));
  const seZ = n > 3 ? 1 / Math.sqrt(n - 3) : 0;
  const ciLo = n > 3 ? Math.tanh(z - 1.96 * seZ) : r;
  const ciHi = n > 3 ? Math.tanh(z + 1.96 * seZ) : r;

  // Spearman rho
  const { ranks: rx } = averageRanks(pairs.map((p) => p.x));
  const { ranks: ry } = averageRanks(pairs.map((p) => p.y));
  const meanRx = rx.reduce((s, v) => s + v, 0) / n;
  const meanRy = ry.reduce((s, v) => s + v, 0) / n;
  let sxxR = 0;
  let syyR = 0;
  let sxyR = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i] - meanRx;
    const dy = ry[i] - meanRy;
    sxxR += dx * dx;
    syyR += dy * dy;
    sxyR += dx * dy;
  }
  const rho = sxxR > 0 && syyR > 0 ? Math.max(-1, Math.min(1, sxyR / Math.sqrt(sxxR * syyR))) : 0;
  const tRho =
    Math.abs(rho) >= 0.999999 ? 1e6 : (rho * Math.sqrt(n - 2)) / Math.sqrt(1 - rho * rho);
  const pRho = tPValue(Math.abs(tRho), n - 2);

  // Linear regression
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;
  const rSquared = r * r;

  const strength = Math.abs(r) >= 0.7 ? "strong" : Math.abs(r) >= 0.4 ? "moderate" : "weak";
  const dir = r >= 0 ? "positive" : "negative";

  return {
    n,
    pearsonR: r,
    pearsonP: pR,
    pearsonCiLower: ciLo,
    pearsonCiUpper: ciHi,
    spearmanRho: rho,
    spearmanP: pRho,
    slope,
    intercept,
    rSquared,
    regressionP: pR,
    interpretation: `Pearson r = ${r.toFixed(3)} (${strength} ${dir} linear correlation, p = ${pR < 0.001 ? "< 0.001" : pR.toFixed(4)}, R² = ${(rSquared * 100).toFixed(1)}%). Spearman ρ = ${rho.toFixed(3)} (p = ${pRho < 0.001 ? "< 0.001" : pRho.toFixed(4)}).`,
  };
}

// ---------------------------------------------------------------------------
// Binary Logistic Regression via Newton-Raphson / IRLS
// ---------------------------------------------------------------------------

function invertMatrix(matrix: number[][]): number[][] | null {
  const n = matrix.length;
  const aug = matrix.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > maxAbs) {
        maxAbs = Math.abs(aug[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) return null;
    if (pivotRow !== col) {
      [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];
    }
    const pivot = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= pivot;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }

  return aug.map((row) => row.slice(n));
}

/**
 * Fits binary logistic regression: logit(P(y=1)) = b0 + b1*x1 + ... + bp*xp
 * Expects designMatrix WITHOUT intercept column (intercept added internally).
 */
export function fitBinaryLogisticRegression(
  designMatrix: number[][],
  outcomes: number[],
  featureNames: string[]
): LogisticModelResult | null {
  const n = outcomes.length;
  if (n < 6 || designMatrix.length !== n) return null;
  const events = outcomes.filter((y) => y === 1).length;
  if (events === 0 || events === n) return null;

  const p = featureNames.length + 1; // + intercept
  const X = designMatrix.map((row) => [1, ...row]);
  const beta = new Array<number>(p).fill(0);
  const warnings: string[] = [];

  if (events < 5 || n - events < 5) {
    warnings.push("Low event count (< 5 cases or non-cases); confidence intervals may be wide.");
  }

  let converged = false;
  let hessianInv: number[][] | null = null;

  for (let iter = 0; iter < 35; iter++) {
    const grad = new Array<number>(p).fill(0);
    const info = Array.from({ length: p }, () => new Array<number>(p).fill(0));

    for (let i = 0; i < n; i++) {
      let eta = 0;
      for (let j = 0; j < p; j++) eta += beta[j] * X[i][j];
      const clampedEta = Math.max(-20, Math.min(20, eta));
      const prob = 1 / (1 + Math.exp(-clampedEta));
      const w = Math.max(1e-6, prob * (1 - prob));
      const diff = outcomes[i] - prob;

      for (let j = 0; j < p; j++) {
        grad[j] += diff * X[i][j];
        for (let k = j; k < p; k++) {
          info[j][k] += w * X[i][j] * X[i][k];
        }
      }
    }

    for (let j = 0; j < p; j++) {
      info[j][j] += 1e-6; // small ridge guard for numerical stability
      for (let k = 0; k < j; k++) {
        info[j][k] = info[k][j];
      }
    }

    const inv = invertMatrix(info);
    if (!inv) {
      warnings.push("Predictor collinearity prevented full Hessian inversion.");
      break;
    }
    hessianInv = inv;

    let maxStep = 0;
    for (let j = 0; j < p; j++) {
      let step = 0;
      for (let k = 0; k < p; k++) {
        step += inv[j][k] * grad[k];
      }
      // Damped step if huge (handles quasi-separation gracefully)
      const damped = Math.max(-3, Math.min(3, step));
      beta[j] += damped;
      maxStep = Math.max(maxStep, Math.abs(damped));
    }

    if (maxStep < 1e-6) {
      converged = true;
      break;
    }
  }

  // Log-likelihoods for McFadden & Nagelkerke R2
  const pNull = events / n;
  const llNull = events * Math.log(pNull) + (n - events) * Math.log(1 - pNull);
  let llModel = 0;
  for (let i = 0; i < n; i++) {
    let eta = 0;
    for (let j = 0; j < p; j++) eta += beta[j] * X[i][j];
    const prob = Math.max(1e-12, Math.min(1 - 1e-12, 1 / (1 + Math.exp(-eta))));
    llModel += outcomes[i] === 1 ? Math.log(prob) : Math.log(1 - prob);
  }
  const mcfaddenR2 = llNull !== 0 ? Math.max(0, 1 - llModel / llNull) : 0;
  const coxSnell = 1 - Math.exp((2 / n) * (llNull - llModel));
  const maxCoxSnell = 1 - Math.exp((2 / n) * llNull);
  const nagelkerkeR2 = maxCoxSnell > 0 ? Math.max(0, Math.min(1, coxSnell / maxCoxSnell)) : 0;

  if (!converged) {
    warnings.push("Model hit iteration cap (possible quasi-complete separation in predictors).");
  }

  const terms: LogisticTermResult[] = featureNames.map((name, idx) => {
    const j = idx + 1;
    const b = beta[j];
    const variance = hessianInv ? Math.max(1e-10, hessianInv[j][j]) : 1;
    const se = Math.sqrt(variance);
    const waldChi2 = (b / se) ** 2;
    const pValue = chiSquarePValue(waldChi2, 1);
    const orVal = Math.exp(Math.max(-15, Math.min(15, b)));
    const ciLower = Math.exp(Math.max(-15, Math.min(15, b - 1.96 * se)));
    const ciUpper = Math.exp(Math.max(-15, Math.min(15, b + 1.96 * se)));
    return {
      name,
      beta: b,
      se,
      waldChi2,
      pValue,
      oddsRatio: orVal,
      ciLower,
      ciUpper,
    };
  });

  if (terms.some((t) => t.se > 10 || t.oddsRatio > 1000)) {
    warnings.push("Large standard error detected; check for sparse cells or collinear covariates.");
  }

  return {
    n,
    events,
    converged,
    mcfaddenR2,
    nagelkerkeR2,
    terms,
    warnings,
  };
}
