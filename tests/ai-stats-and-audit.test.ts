import assert from "node:assert/strict";
import test from "node:test";
import { runDeterministicAiStats } from "../lib/ai/inferentialStats";
import {
  runDataQualityAudit,
  shouldRunDataQualityAudit,
} from "../lib/ai/dataQualityAudit";
import { serializeFormSkipRule } from "../lib/forms/skipLogic";

test("runDeterministicAiStats computes Welch t-test, chi-square, Fisher exact, and Odds Ratio accurately", () => {
  const study = {
    title: "Medical Student Sleep Study",
    questions: [
      { id: "q_year", order: 0, text: "Clinical year group", type: "SINGLE_CHOICE" },
      { id: "q_sleep", order: 1, text: "Average sleep duration (hours)", type: "NUMBER" },
      { id: "q_burnout", order: 2, text: "Experienced burnout", type: "YES_NO" },
    ],
    responses: [
      // Preclinical: higher sleep, mostly No burnout
      { id: "r1", answers: [{ questionId: "q_year", textValue: "Preclinical", numberValue: null }, { questionId: "q_sleep", textValue: "7.5", numberValue: 7.5 }, { questionId: "q_burnout", textValue: "No", numberValue: null }] },
      { id: "r2", answers: [{ questionId: "q_year", textValue: "Preclinical", numberValue: null }, { questionId: "q_sleep", textValue: "8.0", numberValue: 8.0 }, { questionId: "q_burnout", textValue: "No", numberValue: null }] },
      { id: "r3", answers: [{ questionId: "q_year", textValue: "Preclinical", numberValue: null }, { questionId: "q_sleep", textValue: "7.2", numberValue: 7.2 }, { questionId: "q_burnout", textValue: "No", numberValue: null }] },
      { id: "r4", answers: [{ questionId: "q_year", textValue: "Preclinical", numberValue: null }, { questionId: "q_sleep", textValue: "7.8", numberValue: 7.8 }, { questionId: "q_burnout", textValue: "Yes", numberValue: null }] },
      // Clinical: lower sleep, mostly Yes burnout
      { id: "r5", answers: [{ questionId: "q_year", textValue: "Clinical", numberValue: null }, { questionId: "q_sleep", textValue: "5.0", numberValue: 5.0 }, { questionId: "q_burnout", textValue: "Yes", numberValue: null }] },
      { id: "r6", answers: [{ questionId: "q_year", textValue: "Clinical", numberValue: null }, { questionId: "q_sleep", textValue: "5.2", numberValue: 5.2 }, { questionId: "q_burnout", textValue: "Yes", numberValue: null }] },
      { id: "r7", answers: [{ questionId: "q_year", textValue: "Clinical", numberValue: null }, { questionId: "q_sleep", textValue: "4.8", numberValue: 4.8 }, { questionId: "q_burnout", textValue: "Yes", numberValue: null }] },
      { id: "r8", answers: [{ questionId: "q_year", textValue: "Clinical", numberValue: null }, { questionId: "q_sleep", textValue: "5.5", numberValue: 5.5 }, { questionId: "q_burnout", textValue: "No", numberValue: null }] },
    ],
  };

  const result = runDeterministicAiStats(
    study,
    "Is sleep duration significantly different by clinical year?"
  );
  assert.ok(result);
  assert.ok(result.totalTestsRun >= 2);
  assert.match(result.contextBlock, /Welch t\(/);
  assert.match(result.contextBlock, /Cohen's d/);
  assert.match(result.contextBlock, /Mann-Whitney U/);
  assert.match(result.contextBlock, /Fisher's exact/);
  assert.match(result.contextBlock, /Crude OR/);
  // Sleep × clinical year should be ranked first
  const firstBullet = result.contextBlock.split("\n").find((line) => line.startsWith("- "));
  assert.ok(firstBullet?.includes("sleep duration"));
});

test("runDataQualityAudit detects leading wording, double-barreled stems, skewness, outliers, and respects skip logic", () => {
  const skipRule = serializeFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Yes" }, 1);
  const study = {
    title: "Clinic Survey",
    questions: [
      { id: "q0", order: 0, text: "Do you own a car?", type: "YES_NO", required: true },
      { id: "q1", order: 1, text: "How often do you drive?", type: "SHORT_TEXT", required: false, relevant: skipRule },
      { id: "q2", order: 2, text: "Don't you agree our clinic is clearly amazing?", type: "LINEAR_SCALE", required: true },
      { id: "q3", order: 3, text: "How satisfied are you with the staff and how easy is it to access parking?", type: "LINEAR_SCALE", required: true },
      { id: "q4", order: 4, text: "Wait time in minutes", type: "NUMBER", required: true },
    ],
    responses: [
      { id: "r1", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "10", numberValue: 10 }] },
      { id: "r2", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "12", numberValue: 12 }] },
      { id: "r3", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "11", numberValue: 11 }] },
      { id: "r4", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "13", numberValue: 13 }] },
      { id: "r5", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "12", numberValue: 12 }] },
      { id: "r6", answers: [{ questionId: "q0", textValue: "No", numberValue: null }, { questionId: "q2", textValue: "5", numberValue: 5 }, { questionId: "q3", textValue: "4", numberValue: 4 }, { questionId: "q4", textValue: "240", numberValue: 240 }] },
    ],
  };

  assert.equal(shouldRunDataQualityAudit("Audit this dataset before exporting to SPSS"), true);
  assert.equal(shouldRunDataQualityAudit("Draft a summary paragraph"), false);

  const audit = runDataQualityAudit(study);
  assert.ok(audit.findings.some((f) => f.questionRef === "Q2" && f.category === "skip_logic"));
  assert.ok(!audit.findings.some((f) => f.questionRef === "Q2" && f.category === "missingness"));
  assert.ok(audit.findings.some((f) => f.questionRef === "Q3" && f.category === "wording"));
  assert.ok(audit.findings.some((f) => f.questionRef === "Q4" && f.category === "wording"));
  assert.ok(audit.findings.some((f) => f.questionRef === "Q5" && f.category === "distribution"));
});
