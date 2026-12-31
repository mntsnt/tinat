import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPlatformGuideContext,
  shouldIncludePlatformGuide,
} from "../lib/ai/platformGuide";

test("shouldIncludePlatformGuide detects platform, settings, and Telegram questions", () => {
  assert.equal(shouldIncludePlatformGuide("How can I connect with Telegram?"), true);
  assert.equal(shouldIncludePlatformGuide("Where are my notification settings?"), true);
  assert.equal(shouldIncludePlatformGuide("Where is the sample size calculator?"), true);
  assert.equal(shouldIncludePlatformGuide("How do I add skip logic to a form?"), true);
  assert.equal(shouldIncludePlatformGuide("Summarize average sleep hours"), false);
});

test("buildPlatformGuideContext embeds verified routes and attached deep links", () => {
  const studyGuide = buildPlatformGuideContext({
    id: "study_123",
    title: "Sleep Study",
    isForm: false,
  });
  assert.match(studyGuide, /\/researcher\/settings#integrations/);
  assert.match(studyGuide, /\/researcher\/studies\/study_123\?view=visualizations/);
  assert.match(studyGuide, /\/researcher\/studies\/study_123\?view=collectors/);
  assert.match(studyGuide, /\/research-tools\/sample-size-calculator/);
  assert.match(studyGuide, /Do NOT invent any URLs/);

  const formGuide = buildPlatformGuideContext({
    id: "form_456",
    title: "Workshop RSVP",
    isForm: true,
  });
  assert.match(formGuide, /\/forms\/form_456\/responses/);
  assert.match(formGuide, /\/f\/form_456/);
});
