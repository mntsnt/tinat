import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFormGenerationPrompts,
  parseFormAiRequest,
} from "../lib/forms/aiGenerator";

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
