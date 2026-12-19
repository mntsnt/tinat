import test from "node:test";
import assert from "node:assert/strict";
import {
  formatOperationalizationSummary,
  hasVariableOperationalization,
  parseNumericBinsSpec,
  sanitizeVariableCode,
} from "../lib/operationalization";
import { parseOperationalizedScores } from "../lib/export/selection";

test("sanitizeVariableCode and summary helpers handle optional operationalizations", () => {
  assert.equal(sanitizeVariableCode("  sleep_hrs (avg)! "), "SLEEP_HRS_AVG");
  assert.equal(hasVariableOperationalization(undefined), false);
  assert.equal(hasVariableOperationalization({ variableCode: "", unit: " " }), false);
  assert.equal(hasVariableOperationalization({ variableCode: "SLEEP_HRS" }), true);

  assert.equal(
    formatOperationalizationSummary({
      variableCode: "SLEEP_HRS",
      measurementLevel: "CONTINUOUS",
      unit: "hours/night",
      cutoffRule: "Insufficient: <7, Adequate: >=7",
    }),
    "SLEEP_HRS · continuous · unit: hours/night · cutoff: Insufficient: <7, Adequate: >=7"
  );
});

test("parseNumericBinsSpec supports standard ranges, labeled cutoffs, and threshold fallbacks", () => {
  const labeled = parseNumericBinsSpec("Insufficient: <7, Adequate: >=7");
  assert.equal(labeled.length, 2);
  assert.deepEqual(labeled[0], { label: "Insufficient", min: null, max: 7 });
  assert.deepEqual(labeled[1], { label: "Adequate", min: 7, max: null });

  const ranges = parseNumericBinsSpec("<25, 25-44, >=45");
  assert.equal(ranges.length, 3);
  assert.equal(ranges[0].label, "< 25");
  assert.equal(ranges[0].max, 25);
  assert.equal(ranges[1].min, 25);
  assert.ok(ranges[1].max !== null && ranges[1].max >= 44);
  assert.equal(ranges[2].min, 45);

  const fallback = parseNumericBinsSpec("", "25");
  assert.equal(fallback.length, 2);
  assert.deepEqual(fallback[0], { label: "< 25", min: null, max: 25 });
  assert.deepEqual(fallback[1], { label: "≥ 25", min: 25, max: null });
});

test("parseOperationalizedScores validates score payloads cleanly", () => {
  assert.deepEqual(parseOperationalizedScores({}), []);

  const parsed = parseOperationalizedScores({
    operationalizedScores: [
      {
        name: "Sleep Composite",
        sourceQuestionIds: ["q1", "q2"],
        method: "mean",
        reverseQuestionIds: ["q2"],
      },
    ],
  });
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, "Sleep Composite");

  assert.throws(() =>
    parseOperationalizedScores({
      operationalizedScores: [
        {
          name: "Invalid",
          sourceQuestionIds: ["q1"],
          method: "mean",
          reverseQuestionIds: [],
        },
      ],
    })
  );
});
