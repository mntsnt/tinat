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
        model: "openai/gpt-oss-120b",
        choices: [{ message: { content: "  Groq response  " } }],
        usage: { total_tokens: 9 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const provider = new GroqProvider();
    const model = getAIModel("groq-gpt-oss-120b");
    assert.ok(model);
    assert.equal(getAIModel()?.id, "gemini");
    assert.ok(getProviderForModel(model.id) instanceof GroqProvider);
    assert.equal(model.modelCode, "openai/gpt-oss-120b");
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

test("streams incremental deltas via GroqProvider.chatStream", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GROQ_API_KEY_1;
  process.env.GROQ_API_KEY_1 = "groq-stream-test";

  const ssePayload = [
    'data: {"model":"openai/gpt-oss-120b","choices":[{"delta":{"content":"Hello "}}]}\n\n',
    'data: {"model":"openai/gpt-oss-120b","choices":[{"delta":{"content":"world"}}],"usage":{"total_tokens":14}}\n\n',
    "data: [DONE]\n\n",
  ].join("");

  let capturedBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    return new Response(ssePayload, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });
  };

  try {
    const provider = new GroqProvider();
    const chunks = [];
    for await (const chunk of provider.chatStream(
      [{ role: "user", content: "Hi" }],
      { model: "openai/gpt-oss-120b" }
    )) {
      chunks.push(chunk);
    }

    assert.equal(capturedBody?.["max_completion_tokens"], 2048);
    assert.equal(capturedBody?.["reasoning_effort"], "low");
    assert.equal("max_tokens" in (capturedBody ?? {}), false);
    assert.deepEqual(
      chunks.filter((c) => c.delta).map((c) => c.delta),
      ["Hello ", "world"]
    );
    const finalChunk = chunks.at(-1);
    assert.equal(finalChunk?.done, true);
    assert.equal(finalChunk?.tokensUsed, 14);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY_1;
    else process.env.GROQ_API_KEY_1 = originalKey;
  }
});

test("maps Groq 413 and 404 errors to clear provider errors", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.GROQ_API_KEY_1;
  process.env.GROQ_API_KEY_1 = "groq-error-test";

  try {
    const provider = new GroqProvider();

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { message: "Request too large for model on tokens per minute (TPM)" },
        }),
        { status: 413, headers: { "Content-Type": "application/json" } }
      );
    await assert.rejects(
      provider.chat([{ role: "user", content: "Huge prompt" }], {
        model: "openai/gpt-oss-120b",
      }),
      (error: unknown) =>
        error instanceof AIProviderError && error.code === "GROQ_REQUEST_TOO_LARGE"
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: {
            code: "model_not_found",
            message: "The model llama-3.3-70b-versatile has been decommissioned",
          },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    await assert.rejects(
      provider.chat([{ role: "user", content: "Hi" }], {
        model: "openai/gpt-oss-120b",
      }),
      (error: unknown) =>
        error instanceof AIProviderError && error.code === "GROQ_MODEL_UNAVAILABLE"
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.GROQ_API_KEY_1;
    else process.env.GROQ_API_KEY_1 = originalKey;
  }
});
