import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getReachedStudyProgressMilestones } from "../lib/platformEmailNotifications";

describe("getReachedStudyProgressMilestones", () => {
  test("returns each milestone reached at the response target boundaries", () => {
    assert.deepEqual(getReachedStudyProgressMilestones(1, 8), []);
    assert.deepEqual(getReachedStudyProgressMilestones(2, 8), [25]);
    assert.deepEqual(getReachedStudyProgressMilestones(2, 7), [25]);
    assert.deepEqual(getReachedStudyProgressMilestones(4, 8), [25, 50]);
    assert.deepEqual(getReachedStudyProgressMilestones(8, 8), [25, 50, 75, 100]);
  });

  test("handles zero targets and invalid response counts", () => {
    assert.deepEqual(getReachedStudyProgressMilestones(10, 0), []);
    assert.deepEqual(getReachedStudyProgressMilestones(-1, 10), []);
    assert.deepEqual(getReachedStudyProgressMilestones(1.5, 10), []);
  });
});
