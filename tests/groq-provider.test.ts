import assert from "node:assert/strict";
import test from "node:test";
import { getAIModel } from "../lib/ai/models";
import {
  getProviderForModel,
  isAIModelConfigured,
} from "../lib/ai/providers";
import { AIProviderError } from "../lib/ai/providers/provider";
import { getGroqApiKeys, GroqProvider } from "../lib/ai/providers/groq";

const GROQ_KEY_NAMES = [
  "GROQ_API_KEY_1",
  "GROQ_API_KEY_2",
  "GROQ_API_KEY_3",
] as const;

test("rotates Groq keys and retries another key after a rate limit", async () => {
  const originalFetch = globalThis.fetch;
  const originalKeys = GROQ_KEY_NAMES.map((name) => process.env[name]);
  const usedKeys: string[] = [];
  let shouldRateLimit = false;
  let rateLimitFirstAttempt = false;

  process.env.GROQ_API_KEY_1 = "groq-test-a";
  process.env.GROQ_API_KEY_2 = "groq-test-b";
  process.env.GROQ_API_KEY_3 = "groq-test-c";
  globalThis.fetch = async (_input, init) => {
    const authorization = new Headers(init?.headers).get("Authorization") ?? "";
    const apiKey = authorization.replace(/^Bearer\s+/, "");
    usedKeys.push(apiKey);

    if (shouldRateLimit && rateLimitFirstAttempt) {
      rateLimitFirstAttempt = false;
      return new Response(null, { status: 429 });
    }

    return new Response(
      JSON.stringify({
        model: "llama-3.3-70b-versatile",
        choices: [{ message: { content: "  Groq response  " } }],
        usage: { total_tokens: 9 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const provider = new GroqProvider();
    const model = getAIModel("groq-llama-3.3-70b");
    assert.ok(model);
    assert.equal(getAIModel()?.id, "gemini");
    assert.ok(getProviderForModel(model.id) instanceof GroqProvider);
    assert.equal(model.modelCode, "llama-3.3-70b-versatile");
    assert.equal(isAIModelConfigured(model.id), true);
    assert.deepEqual(getGroqApiKeys(), [
      "groq-test-a",
      "groq-test-b",
      "groq-test-c",
    ]);

    for (let index = 0; index < 4; index += 1) {
      await provider.chat(
        [{ role: "user", content: "Summarize this study." }],
        { model: model.modelCode, systemPrompt: "Be accurate." }
      );
    }

    assert.equal(new Set(usedKeys.slice(0, 3)).size, 3);
    assert.equal(usedKeys[3], usedKeys[0]);

    usedKeys.length = 0;
    shouldRateLimit = true;
    rateLimitFirstAttempt = true;
    const response = await provider.chat(
      [{ role: "user", content: "Hello" }],
      { model: model.modelCode }
    );

    assert.equal(usedKeys.length, 2);
    assert.notEqual(usedKeys[0], usedKeys[1]);
    assert.equal(response.content, "Groq response");
    assert.equal(response.modelUsed, model.modelCode);
    assert.equal(response.tokensUsed, 9);

    for (const name of GROQ_KEY_NAMES) delete process.env[name];
    assert.deepEqual(getGroqApiKeys(), []);
    assert.equal(isAIModelConfigured(model.id), false);
    await assert.rejects(
      provider.chat([{ role: "user", content: "Hello" }], {
        model: model.modelCode,
      }),
      (error: unknown) =>
        error instanceof AIProviderError &&
        error.code === "GROQ_API_KEY_NOT_CONFIGURED" &&
        !error.message.includes("groq-test")
    );
  } finally {
    globalThis.fetch = originalFetch;
    GROQ_KEY_NAMES.forEach((name, index) => {
      if (originalKeys[index] === undefined) delete process.env[name];
      else process.env[name] = originalKeys[index];
    });
  }
});
