import assert from "node:assert/strict";
import test from "node:test";
import {
  getGeminiApiKey,
  getGeminiApiKeys,
} from "../lib/ai/gemini";
import { isAIModelConfigured } from "../lib/ai/providers";

const GEMINI_KEY_NAMES = [
  "GEMINI_API_KEY_1",
  "GEMINI_API_KEY_2",
  "GEMINI_API_KEY_3",
  "GEMINI_API_KEY",
] as const;

test("rotates through numbered Gemini keys and supports the legacy key", () => {
  const originalKeys = GEMINI_KEY_NAMES.map((name) => process.env[name]);
  process.env.GEMINI_API_KEY_1 = "gemini-test-a";
  process.env.GEMINI_API_KEY_2 = "gemini-test-b";
  process.env.GEMINI_API_KEY_3 = "gemini-test-c";

  try {
    assert.deepEqual(getGeminiApiKeys(), [
      "gemini-test-a",
      "gemini-test-b",
      "gemini-test-c",
    ]);
    assert.equal(isAIModelConfigured("gemini"), true);

    const selectedKeys = Array.from({ length: 4 }, () => getGeminiApiKey());
    assert.equal(new Set(selectedKeys.slice(0, 3)).size, 3);
    assert.equal(selectedKeys[3], selectedKeys[0]);

    for (const name of GEMINI_KEY_NAMES.slice(0, 3)) delete process.env[name];
    process.env.GEMINI_API_KEY = "legacy-gemini-test-key";
    assert.deepEqual(getGeminiApiKeys(), ["legacy-gemini-test-key"]);
    assert.equal(isAIModelConfigured("gemini"), true);
  } finally {
    GEMINI_KEY_NAMES.forEach((name, index) => {
      if (originalKeys[index] === undefined) delete process.env[name];
      else process.env[name] = originalKeys[index];
    });
  }
});
