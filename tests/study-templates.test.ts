import assert from "node:assert/strict";
import test from "node:test";
import {
  getStudyTemplateById,
  STUDY_STARTER_TEMPLATES,
} from "../lib/studies/templates";

test("all study starter templates are well-formed and complete", () => {
  assert.ok(STUDY_STARTER_TEMPLATES.length >= 4);
  const ids = new Set<string>();

  for (const tpl of STUDY_STARTER_TEMPLATES) {
    assert.equal(ids.has(tpl.id), false, `Duplicate template id: ${tpl.id}`);
    ids.add(tpl.id);
    assert.equal(getStudyTemplateById(tpl.id)?.id, tpl.id);
    assert.ok(tpl.title.trim().length > 5);
    assert.ok(tpl.objective.trim().length > 10);
    assert.ok(tpl.questions.length >= 6);

    for (const q of tpl.questions) {
      assert.ok(q.text.trim().length > 5);
      if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
        assert.ok(q.options.length >= 3, `Expected options for: ${q.text}`);
      }
      if (q.type === "LINEAR_SCALE") {
        assert.ok(
          typeof q.scaleMin === "number" &&
            typeof q.scaleMax === "number" &&
            q.scaleMax > q.scaleMin
        );
      }
    }
  }

  assert.ok(getStudyTemplateById("kap-survey"));
  assert.ok(getStudyTemplateById("mental-health-screening"));
  assert.ok(getStudyTemplateById("clinic-exit-interview"));
  assert.ok(getStudyTemplateById("community-health-needs"));
});
