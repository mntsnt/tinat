import assert from "node:assert/strict";
import test from "node:test";
import { getAIModel } from "../lib/ai/models";

test("resolves Groq model IDs, legacy aliases, and provider model codes", () => {
  const model = getAIModel("groq-gpt-oss-120b");

  assert.equal(model?.providerId, "GROQ");
  assert.equal(model?.modelCode, "openai/gpt-oss-120b");
  assert.equal(getAIModel("openai/gpt-oss-120b")?.id, "groq-gpt-oss-120b");
  assert.equal(getAIModel("groq-llama-3.3-70b")?.id, "groq-gpt-oss-120b");
  assert.equal(getAIModel("llama-3.3-70b-versatile")?.id, "groq-gpt-oss-120b");
});

test("resolves OpenRouter free model ID and model code", () => {
  const model = getAIModel("openrouter-free");

  assert.equal(model?.providerId, "OPENROUTER");
  assert.equal(model?.modelCode, "openrouter/free");
  assert.equal(getAIModel("openrouter/free")?.id, "openrouter-free");
});

test("keeps Gemini as the default and rejects unknown model IDs", () => {
  assert.equal(getAIModel()?.id, "gemini");
  assert.equal(getAIModel()?.modelCode, "gemini-3-flash-preview");
  assert.equal(getAIModel("gemini-3.6-flash")?.id, "gemini");
  assert.equal(getAIModel("not-a-model"), null);
  assert.equal(getAIModel("nvidia-nemotron-lightning"), null);
});
