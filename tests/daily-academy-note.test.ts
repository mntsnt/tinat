import assert from "node:assert/strict";
import test from "node:test";
import { getDailyAcademyNote } from "../lib/dailyAcademyNote";
import {
  buildFormGenerationPrompts,
  parseFormAiRequest,
} from "../lib/forms/aiGenerator";

test("getDailyAcademyNote returns a deterministic, non-empty Academy note for a date key", () => {
  const first = getDailyAcademyNote("2026-12-29");
  const repeat = getDailyAcademyNote("2026-12-29");

  assert.ok(first, "expected a daily Academy note");
  assert.deepEqual(first, repeat);
  assert.match(first.href, /^\/academy\/[^/]+\/[^/]+$/);
  assert.ok(first.takeaway.length > 20);
  assert.ok(first.moduleNumber >= 1 && first.moduleNumber <= 13);
  if (first.quickCheck) {
    assert.ok(first.quickCheck.options.length >= 2);
    assert.ok(
      first.quickCheck.correctIndex >= 0 &&
        first.quickCheck.correctIndex < first.quickCheck.options.length
    );
  }
});

test("parseFormAiRequest and buildFormGenerationPrompts support bilingual Ethiopian languages", () => {
  const parsed = parseFormAiRequest({
    mode: "prompt",
    prompt: "Sleep habits and stress among medical students",
    questionCount: 8,
    language: "Amharic",
    bilingual: true,
    modelId: "gemini",
  });

  assert.equal(parsed.language, "Amharic");
  assert.equal(parsed.bilingual, true);

  const prompts = buildFormGenerationPrompts(parsed);
  assert.match(prompts.systemPrompt, /bilingually/i);
  assert.match(prompts.systemPrompt, /Amharic/);
  assert.match(prompts.systemPrompt, /Ge'ez/);
  assert.match(prompts.userPrompt, /bilingual/i);

  const englishParsed = parseFormAiRequest({
    mode: "prompt",
    prompt: "Sleep habits among students",
    language: "English",
    bilingual: true,
  });
  assert.equal(englishParsed.bilingual, false);
});
