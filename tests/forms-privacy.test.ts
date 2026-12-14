import test from "node:test";
import assert from "node:assert/strict";
import {
  isTinatFormRecord,
  NON_FORM_STUDY_WHERE,
  TINAT_FORM_WHERE,
} from "../lib/forms/classification";

test("isTinatFormRecord identifies standalone Tinat Forms by category or tag", () => {
  assert.equal(isTinatFormRecord({ category: "Tinat Form", tags: [] }), true);
  assert.equal(isTinatFormRecord({ category: "Public Health", tags: ["Tinat Form"] }), true);
  assert.equal(isTinatFormRecord({ category: "Public Health", tags: ["Survey"] }), false);
  assert.equal(isTinatFormRecord(null), false);
});

test("NON_FORM_STUDY_WHERE and TINAT_FORM_WHERE expose complementary Prisma filters", () => {
  assert.ok("NOT" in NON_FORM_STUDY_WHERE);
  assert.ok("OR" in TINAT_FORM_WHERE);
});
