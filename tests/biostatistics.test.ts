import test from "node:test";
import assert from "node:assert/strict";
import {
  bivariateCorrelationAndRegression,
  chiSquarePValue,
  fisherExact2x2,
  fitBinaryLogisticRegression,
  kruskalWallisTest,
  mannWhitneyUTest,
  oneWayAnova,
  summarizeNumeric,
  welchTTest,
} from "../lib/biostatistics";

test("summarizeNumeric computes exact quartiles, mean, and sample SD", () => {
  const s = summarizeNumeric([10, 20, 30, 40, 50]);
  assert.equal(s.n, 5);
  assert.equal(s.mean, 30);
  assert.equal(s.median, 30);
  assert.equal(s.q1, 20);
  assert.equal(s.q3, 40);
  assert.equal(s.iqr, 20);
  assert.ok(Math.abs(s.sd - Math.sqrt(250)) < 1e-9);
});

test("chiSquarePValue and fisherExact2x2 match established statistical values", () => {
  // Chi-square(df=1) = 3.8415 -> p ~ 0.05
  const p = chiSquarePValue(3.8414588, 1);
  assert.ok(Math.abs(p - 0.05) < 0.001);

  // Fisher exact test: [[3,1],[1,3]] -> two-sided exact p = 0.485714...
  const fp = fisherExact2x2(3, 1, 1, 3);
  assert.ok(Math.abs(fp - 0.4857142857) < 0.002);
});

test("welchTTest and mannWhitneyUTest detect significant group differences", () => {
  const a = { name: "Control", values: [10, 12, 11, 13, 12, 14] };
  const b = { name: "Intervention", values: [20, 22, 21, 23, 22, 24] };

  const tRes = welchTTest(a, b);
  assert.ok(tRes);
  assert.equal(tRes.significant, true);
  assert.ok(tRes.pValue < 0.001);
  assert.ok(Math.abs((tRes.meanDiff?.diff || 0) - -10) < 1e-9);

  const mwRes = mannWhitneyUTest(a, b);
  assert.ok(mwRes);
  assert.equal(mwRes.significant, true);
  assert.equal(mwRes.statistic, 0);
  assert.ok(mwRes.pValue < 0.01);
});

test("oneWayAnova and kruskalWallisTest evaluate 3+ groups accurately", () => {
  const groups = [
    { name: "Low", values: [2, 3, 4, 3, 2] },
    { name: "Medium", values: [6, 7, 8, 7, 6] },
    { name: "High", values: [12, 13, 14, 13, 12] },
  ];

  const anova = oneWayAnova(groups);
  assert.ok(anova);
  assert.equal(anova.significant, true);
  assert.ok(anova.pValue < 0.001);
  assert.ok(anova.effectSize > 0.9);

  const kw = kruskalWallisTest(groups);
  assert.ok(kw);
  assert.equal(kw.significant, true);
  assert.ok(kw.pValue < 0.005);
});

test("bivariateCorrelationAndRegression computes exact linear slope and R-squared", () => {
  const res = bivariateCorrelationAndRegression([1, 2, 3, 4, 5], [3, 5, 7, 9, 11]);
  assert.ok(res);
  assert.ok(Math.abs(res.pearsonR - 1) < 1e-9);
  assert.ok(Math.abs(res.spearmanRho - 1) < 1e-9);
  assert.ok(Math.abs(res.slope - 2) < 1e-9);
  assert.ok(Math.abs(res.intercept - 1) < 1e-9);
  assert.ok(Math.abs(res.rSquared - 1) < 1e-9);
});

test("fitBinaryLogisticRegression converges and estimates positive Odds Ratio", () => {
  // Simple exposure-outcome dataset: exposed (1) has much higher odds of event (y=1)
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < 30; i++) {
    X.push([1]);
    y.push(i < 24 ? 1 : 0); // 24/30 events -> odds = 4
  }
  for (let i = 0; i < 30; i++) {
    X.push([0]);
    y.push(i < 6 ? 1 : 0); // 6/30 events -> odds = 0.25 -> true OR = 16
  }

  const model = fitBinaryLogisticRegression(X, y, ["Exposed"]);
  assert.ok(model);
  assert.equal(model.converged, true);
  assert.equal(model.n, 60);
  assert.equal(model.events, 30);
  assert.ok(Math.abs(model.terms[0].oddsRatio - 16) < 0.1);
  assert.ok(model.terms[0].pValue < 0.001);
});

test("mannWhitneyUTest applies exact N(N-1) tie correction matching scipy", () => {
  // Verified against scipy.stats.mannwhitneyu(..., method='asymptotic', use_continuity=False)
  const a = { name: "A", values: [1, 2, 2, 2, 3, 4, 4, 5] };
  const b = { name: "B", values: [2, 3, 3, 4, 5, 5, 6, 7] };

  const res = mannWhitneyUTest(a, b);
  assert.ok(res);
  assert.equal(res.statistic, 15.5);
  assert.ok(Math.abs(res.pValue - 0.07814079427582743) < 1e-4, `Expected ~0.07814, got ${res.pValue}`);
});
