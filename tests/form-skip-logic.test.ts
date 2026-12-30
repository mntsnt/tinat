import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateFormSkipRule,
  formatSkipRuleSummary,
  getVisibleFormQuestions,
  normalizeFormSkipRule,
  parseFormSkipRule,
  serializeFormSkipRule,
} from "../lib/forms/skipLogic";

test("normalizeFormSkipRule and serialize/parse prevent forward references and cycles", () => {
  // First question (order 0) can never depend on anything
  assert.equal(normalizeFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Yes" }, 0), null);
  // Cannot depend on self or future question
  assert.equal(normalizeFormSkipRule({ dependsOnOrder: 1, operator: "EQUALS", value: "Yes" }, 1), null);
  assert.equal(normalizeFormSkipRule({ dependsOnOrder: 3, operator: "EQUALS", value: "Yes" }, 2), null);
  // Invalid operator or blank value
  assert.equal(normalizeFormSkipRule({ dependsOnOrder: 0, operator: "BOGUS", value: "Yes" }, 1), null);
  assert.equal(normalizeFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "   " }, 1), null);

  const serialized = serializeFormSkipRule({ questionIndex: 0, operator: "equals", value: "Yes" }, 2);
  assert.ok(serialized);
  const parsed = parseFormSkipRule(serialized, 2);
  assert.deepEqual(parsed, { dependsOnOrder: 0, operator: "EQUALS", value: "Yes" });
  assert.equal(formatSkipRuleSummary(parsed!), 'Show if Q1 equals "Yes"');

  // Non-JSON XLSForm expression returns null gracefully
  assert.equal(parseFormSkipRule("${age} > 18", 2), null);
});

test("evaluateFormSkipRule handles all operators and unanswered parents safely", () => {
  // Unanswered parent never shows a conditional question (even NOT_EQUALS)
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Yes" }, ""), false);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "NOT_EQUALS", value: "No" }, undefined), false);

  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Yes" }, "yes"), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Transport" }, ["Food", "Transport"]), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "NOT_EQUALS", value: "No" }, "Yes"), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "NOT_EQUALS", value: "No" }, ["Yes", "No"]), false);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "CONTAINS", value: "bole" }, "Near Bole Medhanialem"), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "GREATER_THAN", value: "3" }, 4), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "GREATER_THAN", value: "3" }, 3), false);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "LESS_THAN_OR_EQUAL", value: "18" }, 18), true);
  assert.equal(evaluateFormSkipRule({ dependsOnOrder: 0, operator: "LESS_THAN_OR_EQUAL", value: "18" }, 19), false);
});

test("getVisibleFormQuestions cascades chained rules cleanly", () => {
  const questions = [
    { id: "q0", order: 0, type: "YES_NO", relevant: null },
    {
      id: "q1",
      order: 1,
      type: "SINGLE_CHOICE",
      relevant: serializeFormSkipRule({ dependsOnOrder: 0, operator: "EQUALS", value: "Yes" }, 1),
    },
    {
      id: "q2",
      order: 2,
      type: "SHORT_TEXT",
      relevant: serializeFormSkipRule({ dependsOnOrder: 1, operator: "EQUALS", value: "Other" }, 2),
    },
    { id: "q3", order: 3, type: "SHORT_TEXT", relevant: null },
  ];

  // Unanswered Q0 -> only Q0 and Q3 visible
  assert.deepEqual(
    getVisibleFormQuestions(questions, {}).map((q) => q.id),
    ["q0", "q3"]
  );

  // Q0=No even with stale Q1="Other" -> Q1 and Q2 BOTH stay hidden!
  assert.deepEqual(
    getVisibleFormQuestions(questions, { q0: "No", q1: "Other" }).map((q) => q.id),
    ["q0", "q3"]
  );

  // Q0=Yes, Q1="Bole" -> Q0, Q1, Q3 visible
  assert.deepEqual(
    getVisibleFormQuestions(questions, { q0: "Yes", q1: "Bole" }).map((q) => q.id),
    ["q0", "q1", "q3"]
  );

  // Q0=Yes, Q1="Other" -> all visible
  assert.deepEqual(
    getVisibleFormQuestions(questions, { q0: "Yes", q1: "Other" }).map((q) => q.id),
    ["q0", "q1", "q2", "q3"]
  );
});
