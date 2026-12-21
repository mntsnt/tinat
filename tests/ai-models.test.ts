import assert from "node:assert/strict";
import test from "node:test";
import { getAIModel } from "../lib/ai/models";

test("resolves Groq model IDs and provider model codes", () => {
  const model = getAIModel("groq-llama-3.3-70b");

  assert.equal(model?.providerId, "GROQ");
  assert.equal(
    getAIModel("llama-3.3-70b-versatile")?.id,
    "groq-llama-3.3-70b"
  );
});

test("keeps Gemini as the default and rejects unknown model IDs", () => {
  assert.equal(getAIModel()?.id, "gemini");
  assert.equal(getAIModel()?.modelCode, "gemini-3-flash-preview");
  assert.equal(getAIModel("gemini-3.6-flash")?.id, "gemini");
  assert.equal(getAIModel("not-a-model"), null);
  assert.equal(getAIModel("nvidia-nemotron-lightning"), null);
});
