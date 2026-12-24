export type SampleSizeResult = {
  value: number | null;
  base: number | null;
  nonResponse: number | null;
  formula: string;
  variables: Record<string, string>;
  steps: string[];
  interpretation: string;
  assumptions: string[];
};

const normalQuantileTable: Record<number, number> = {
  0.80: 0.8416212335729143,
  0.85: 1.0364333894937898,
  0.90: 1.2815515655446004,
  0.95: 1.6448536269514722,
  0.99: 2.3263478740408408,
};

function inverseNormal01(p: number): number {
  if (p <= 0) return Number.NEGATIVE_INFINITY;
  if (p >= 1) return Number.POSITIVE_INFINITY;
  if (normalQuantileTable[Number(p.toFixed(2))]) return normalQuantileTable[Number(p.toFixed(2))];

  const a = [-39.69683028665376, 220.9460984245215, -275.9285104469687, 138.3577518672690, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  let q: number;
  let result: number;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    result = (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
      ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else if (p > phigh) {
    q = Math.sqrt(-2 * Math.log(1-p));
    result = -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) /
      ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else {
    q = p - 0.5;
    const r = q*q;
    result = (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q /
      (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  return result;
}

function zForConfidence(confidence: number) { return inverseNormal01((1 + confidence) / 2); }
function zForPower(power: number) { return inverseNormal01(power); }

function adjustment(base: number, nonResponse: number, population?: number, designEffect = 1) {
  if (!Number.isFinite(base) || base <= 0) return null;
  let value = Math.ceil(base);
  if (designEffect > 0) value = Math.ceil(value * designEffect);
  if (nonResponse > 0 && nonResponse < 100) value = Math.ceil(value / (1 - nonResponse / 100));
  if (population && population > 0) value = Math.min(value, population);
  return value;
}

export function singleProportion(p: number, margin: number, confidence: number, population?: number, nonResponse = 0, designEffect = 1): SampleSizeResult {
  if (!(p > 0 && p < 1) || !(margin > 0 && margin < 1) || !(confidence > 0 && confidence < 1)) return invalid("Use 0 < p < 1, 0 < margin < 1, and 0 < confidence < 1.");
  const z = zForConfidence(confidence);
  const raw = (z * z * p * (1 - p)) / (margin * margin);
  let base = raw;
  if (population && population > 0) base = (raw * population) / (raw + population - 1);
  const adjusted = adjustment(base, nonResponse, population, designEffect);
  return {
    value: adjusted,
    base: Math.ceil(base),
    nonResponse: nonResponse > 0 && nonResponse < 100 ? Math.ceil(base / (1 - nonResponse / 100)) : null,
    formula: population && population > 0
      ? "n = [z²p(1-p)/d²] / [1 + ((z²p(1-p)/d²)-1)/N]"
      : "n = z²p(1-p)/d²",
    variables: { z: "standard normal value", p: "expected proportion", d: "absolute precision", N: "finite population size", DEFF: "design effect", NR: "anticipated non-response rate" },
    steps: [`z = ${z}`, `p(1-p) = ${p * (1 - p)}`, `d² = ${margin * margin}`, `Initial n = ${raw.toFixed(3)}`, population ? `Finite-population adjusted n = ${base.toFixed(3)}` : "No finite-population correction", designEffect > 1 ? `Design effect × ${designEffect}` : "No cluster design effect", nonResponse > 0 ? `Divide by (1 - ${nonResponse / 100})` : "No non-response adjustment"],
    interpretation: `Plan for approximately ${adjusted ?? "an indeterminate"} participants.`,
    assumptions: ["Simple random sampling or equivalent independence.", "The stated p is plausible.", "The margin d is absolute proportion precision.", "Cluster design effects require cluster-size assumptions and a statistician review."],
  };
}

export function singleMean(mean: number, standardDeviation: number, margin: number, confidence: number, population?: number, nonResponse = 0, designEffect = 1): SampleSizeResult {
  void mean;
  if (!(standardDeviation > 0) || !(margin > 0) || !(confidence > 0 && confidence < 1)) return invalid("Standard deviation and margin must be positive; confidence must be between 0 and 1.");
  const z = zForConfidence(confidence);
  const raw = (z * z * standardDeviation * standardDeviation) / (margin * margin);
  let base = raw;
  if (population && population > 0) base = (raw * population) / (raw + population - 1);
  const adjusted = adjustment(base, nonResponse, population, designEffect);
  return {
    value: adjusted,
    base: Math.ceil(base),
    nonResponse: nonResponse > 0 && nonResponse < 100 ? Math.ceil(base / (1 - nonResponse / 100)) : null,
    formula: population ? "n = [(zσ/d)² × N] / [(zσ/d)² + N - 1]" : "n = (zσ/d)²",
    variables: { z: "standard normal value", σ: "population standard deviation", d: "absolute precision", N: "finite population size", DEFF: "design effect", NR: "anticipated non-response rate" },
    steps: [`z = ${z}`, `σ = ${standardDeviation}`, `d = ${margin}`, `Initial n = ${raw.toFixed(3)}`, population ? `Finite-population adjusted n = ${base.toFixed(3)}` : "No finite-population correction"],
    interpretation: `Plan for approximately ${adjusted ?? "an indeterminate"} participants.`,
    assumptions: ["Random sampling.", "The standard deviation is a reliable estimate.", "Normal approximation or an appropriate mean inference method.", "The mean value itself is not used in this formula, only the margin and standard deviation."],
  };
}

export function twoProportions(p1: number, p2: number, power: number, confidence: number, allocation = 1, nonResponse = 0, designEffect = 1): SampleSizeResult {
  if (!(p1 > 0 && p1 < 1) || !(p2 > 0 && p2 < 1) || !(power > 0 && power < 1) || !(confidence > 0 && confidence < 1) || !(allocation > 0)) return invalid("Use valid proportions, confidence, power and allocation ratio.");
  const zAlpha = zForConfidence(confidence);
  const zBeta = zForPower(power);
  const pooled = (p1 + allocation * p2) / (1 + allocation);
  const n2 = (
    (zAlpha * Math.sqrt((1 + allocation) * pooled * (1 - pooled)) +
      zBeta * Math.sqrt(allocation * p1 * (1 - p1) + p2 * (1 - p2))) ** 2
  ) / (allocation * (p1 - p2) ** 2);
  const n1 = allocation * n2;
  const base = n1 + n2;
  const adjusted = adjustment(base, nonResponse, undefined, designEffect);
  return {
    value: adjusted,
    base: Math.ceil(base),
    nonResponse: nonResponse > 0 && nonResponse < 100 ? Math.ceil(base / (1 - nonResponse / 100)) : null,
    formula: "Allocation-ratio two-proportion approximation; n₁ = r·n₂",
    variables: { zα: "two-sided confidence critical value", zβ: "power critical value", p1: "expected proportion in group 1", p2: "expected proportion in group 2", r: "allocation ratio" },
    steps: [`zα = ${zAlpha}`, `zβ = ${zBeta}`, `Pooled approximate p̄ = ${pooled}`, `Effect difference = ${p1 - p2}`, `Smaller/reference-arm n₂ = ${n2.toFixed(3)}`, `Allocated first-arm n₁ = ${n1.toFixed(3)}`, `Final base total = ${base.toFixed(3)}`],
    interpretation: `Plan for approximately ${adjusted ?? "an indeterminate"} participants across both groups.`,
    assumptions: ["Independent groups.", "Approximate two-sided normal formula.", "Adequate expected event counts.", "Validate exact or continuity-corrected formulas for small samples."],
  };
}

export function twoMeans(meanDifference: number, standardDeviation: number, power: number, confidence: number, allocation = 1, nonResponse = 0, designEffect = 1): SampleSizeResult {
  if (!(standardDeviation > 0) || !(meanDifference > 0) || !(power > 0 && power < 1) || !(confidence > 0 && confidence < 1) || !(allocation > 0)) return invalid("Use a positive mean difference and standard deviation, and valid power/confidence.");
  const zAlpha = zForConfidence(confidence);
  const zBeta = zForPower(power);
  const nReference = ((zAlpha + zBeta) ** 2 * standardDeviation ** 2 * (1 + 1 / allocation)) / (meanDifference ** 2);
  const nAllocated = allocation * nReference;
  const base = nReference + nAllocated;
  const adjusted = adjustment(base, nonResponse, undefined, designEffect);
  return {
    value: adjusted,
    base: Math.ceil(base),
    nonResponse: nonResponse > 0 && nonResponse < 100 ? Math.ceil(base / (1 - nonResponse / 100)) : null,
    formula: "n₂ ≈ (zα+zβ)²σ²(1+1/r)/Δ²; n₁ = r·n₂",
    variables: { zα: "confidence critical value", zβ: "power critical value", σ: "common or pooled standard deviation", Δ: "clinically meaningful mean difference", r: "allocation ratio" },
    steps: [`zα = ${zAlpha}`, `zβ = ${zBeta}`, `σ = ${standardDeviation}`, `Δ = ${meanDifference}`, `Reference-arm n₂ = ${nReference.toFixed(3)}`, `Allocated-arm n₁ = ${nAllocated.toFixed(3)}`, `Base total = ${base.toFixed(3)}`],
    interpretation: `Plan for approximately ${adjusted ?? "an indeterminate"} participants across both groups.`,
    assumptions: ["Independent normally distributed outcomes.", "Equal or appropriately modeled variances.", "A common standard deviation is estimated reliably.", "Consult a statistician for repeated measures, longitudinal or cluster trials."],
  };
}

function invalid(message: string): SampleSizeResult {
  return { value: null, base: null, nonResponse: null, formula: "Not calculated", variables: {}, steps: [message], interpretation: "Result unavailable until valid inputs are provided.", assumptions: ["Check units and assumptions before using the result."] };
}
