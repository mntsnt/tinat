import test from "node:test";
import assert from "node:assert/strict";
import {
  buildStarterScriptForStudy,
  parseCsvPreview,
  stripCodebookComments,
} from "../lib/graphStudyDataset";

test("stripCodebookComments removes leading # metadata lines before CSV header", () => {
  const raw = [
    "# TINAT DE-IDENTIFIED DATA EXPORT",
    "# Study Title: Maternal Health",
    "",
    '"Respondent Code","Age Band","Satisfaction"',
    '"resp_1","25-34","5"',
  ].join("\n");

  const stripped = stripCodebookComments(raw);
  assert.ok(stripped.startsWith('"Respondent Code","Age Band","Satisfaction"'));
  assert.equal(stripped.split("\n").length, 2);
});

test("parseCsvPreview detects numeric and categorical study columns while ignoring metadata", () => {
  const csv = [
    '"Respondent Code","Submitted At","Region","Age Score","Notes [FREE_TEXT_NEEDS_REVIEW]"',
    '"r1","2026-12-01","Addis Ababa","42","Some free text"',
    '"r2","2026-12-02","Oromia","38","More notes"',
  ].join("\n");

  const preview = parseCsvPreview(csv);
  assert.equal(preview.rowCount, 2);
  assert.deepEqual(preview.numericColumns, ["Age Score"]);
  assert.deepEqual(preview.categoricalColumns, ["Region"]);
});

test("buildStarterScriptForStudy produces valid scripts using detected study columns", () => {
  const script = buildStarterScriptForStudy("Maternal Study", {
    headers: ["Respondent Code", "Region", "Age Score"],
    rows: [["r1", "Addis Ababa", "42"]],
    rowCount: 12,
    numericColumns: ["Age Score"],
    categoricalColumns: ["Region"],
  });

  assert.match(script, /pd\.read_csv\("\/dataset\.csv"\)/);
  assert.match(script, /"Region"/);
  assert.match(script, /"Age Score"/);
});
