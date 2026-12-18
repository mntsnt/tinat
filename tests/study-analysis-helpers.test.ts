import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  auditResponseQuality,
  buildAnalysisVariables,
  getMissingCellsForQuestion,
  resolveVariableNumericValue,
  type QuestionData,
  type ResponseItem,
} from "@/app/researcher/studies/[id]/studyAnalysisHelpers";

describe("study analysis data quality", () => {
  it("counts missing grid rows and prefer-not-to-answer cells", () => {
    const questions: QuestionData[] = [
      { id: "required", text: "Required answer", type: "SHORT_TEXT", order: 0 },
      {
        id: "grid",
        text: "Grid question",
        type: "MULTIPLE_CHOICE_GRID",
        order: 1,
        rows: [
          { id: "row_1", text: "First row", value: "first", order: 0 },
          { id: "row_2", text: "Second row", value: "second", order: 1 },
        ],
      },
    ];
    const responses: ResponseItem[] = [
      {
        id: "incomplete",
        submittedAt: "2026-12-18T00:00:00.000Z",
        answers: [
          { questionId: "required", textValue: "PREFER_NOT_TO_ANSWER" },
          { questionId: "grid", textValue: JSON.stringify({ first: "yes" }) },
        ],
      },
      {
        id: "complete",
        submittedAt: "2026-12-18T00:01:00.000Z",
        answers: [
          { questionId: "required", textValue: "Answered" },
          {
            questionId: "grid",
            textValue: JSON.stringify({ first: "yes", second: "no" }),
          },
        ],
      },
    ];

    const audit = auditResponseQuality(questions, responses);
    assert.deepEqual([...audit.missingRequiredIds], ["incomplete"]);
    assert.equal(audit.missingCellsByQuestion.get("required"), 1);
    assert.equal(audit.missingCellsByQuestion.get("grid"), 1);
    assert.deepEqual(
      getMissingCellsForQuestion(responses[0], questions[1]).map((cell) => cell.rowLabel),
      ["Second row"]
    );
  });
});

describe("operationalized score variables", () => {
  it("calculates a reverse-coded mean and leaves incomplete scores missing", () => {
    const questions: QuestionData[] = [
      {
        id: "item_1",
        text: "Item one",
        type: "LINEAR_SCALE",
        order: 0,
        scaleMin: 1,
        scaleMax: 5,
      },
      {
        id: "item_2",
        text: "Item two",
        type: "LINEAR_SCALE",
        order: 1,
        scaleMin: 1,
        scaleMax: 5,
      },
    ];
    const [score] = buildAnalysisVariables(questions, [
      {
        id: "score_1",
        name: "Wellbeing score",
        kind: "composite_score",
        sourceQuestionIds: ["item_1", "item_2"],
        method: "mean",
        reverseQuestionIds: ["item_2"],
        reverseRanges: { item_2: { min: 1, max: 5 } },
      },
    ]).slice(-1);

    const complete: ResponseItem = {
      id: "complete",
      submittedAt: "2026-12-18T00:00:00.000Z",
      answers: [
        { questionId: "item_1", textValue: "2" },
        { questionId: "item_2", textValue: "5" },
      ],
    };
    const incomplete: ResponseItem = {
      id: "incomplete",
      submittedAt: "2026-12-18T00:01:00.000Z",
      answers: [{ questionId: "item_1", textValue: "2" }],
    };

    assert.equal(resolveVariableNumericValue(complete, score), 1.5);
    assert.equal(resolveVariableNumericValue(incomplete, score), null);
  });
});
