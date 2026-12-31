import assert from "node:assert/strict";
import test from "node:test";
import { getAIModel } from "../lib/ai/models";
import {
  getAIModelEnvironmentVariables,
  getProviderForModel,
  isAIModelConfigured,
} from "../lib/ai/providers";
import { AIProviderError } from "../lib/ai/providers/provider";
import {
  getOpenRouterApiKeys,
  OpenRouterProvider,
} from "../lib/ai/providers/openrouter";

const OPENROUTER_KEY_NAMES = [
  "OPENROUTER_API_KEY",
  "OPENROUTER_API_KEY_1",
  "OPENROUTER_API_KEY_2",
  "OPENROUTER_API_KEY_3",
] as const;

function saveAndClearKeys(): Array<string | undefined> {
  const saved = OPENROUTER_KEY_NAMES.map((name) => process.env[name]);
  for (const name of OPENROUTER_KEY_NAMES) delete process.env[name];
  return saved;
}

function restoreKeys(saved: Array<string | undefined>): void {
  OPENROUTER_KEY_NAMES.forEach((name, index) => {
    if (saved[index] === undefined) delete process.env[name];
    else process.env[name] = saved[index];
  });
}

test("resolves OPENROUTER_API_KEY, sends attribution headers, and fails over on 429", async () => {
  const originalFetch = globalThis.fetch;
  const savedKeys = saveAndClearKeys();
  const usedKeys: string[] = [];
  let capturedHeaders = new Headers();
  let capturedBody: Record<string, unknown> = {};
  let rateLimitFirst = true;

  process.env.OPENROUTER_API_KEY = "or-test-primary";
  process.env.OPENROUTER_API_KEY_1 = "or-test-backup";
  process.env.OPENROUTER_API_KEY_2 = "or-test-primary"; // duplicate should be deduped

  globalThis.fetch = async (_input, init) => {
    capturedHeaders = new Headers(init?.headers);
    capturedBody = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    const apiKey = (capturedHeaders.get("Authorization") ?? "").replace(
      /^Bearer\s+/,
      ""
    );
    usedKeys.push(apiKey);

    if (rateLimitFirst) {
      rateLimitFirst = false;
      return new Response(null, { status: 429 });
    }

    return new Response(
      JSON.stringify({
        model: "google/gemma-4-31b-it:free",
        choices: [{ message: { content: "  OpenRouter response  " } }],
        usage: { total_tokens: 42 },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  try {
    const model = getAIModel("openrouter-free");
    assert.ok(model);
    assert.equal(model.providerId, "OPENROUTER");
    assert.equal(model.modelCode, "openrouter/free");
    assert.ok(getProviderForModel(model.id) instanceof OpenRouterProvider);
    assert.equal(isAIModelConfigured(model.id), true);
    assert.ok(getAIModelEnvironmentVariables(model.id).includes("OPENROUTER_API_KEY"));
    assert.deepEqual(getOpenRouterApiKeys(), ["or-test-primary", "or-test-backup"]);

    const provider = new OpenRouterProvider();
    const response = await provider.chat(
      [{ role: "user", content: "Summarize this study." }],
      { model: model.modelCode, systemPrompt: "Be concise." }
    );

    assert.equal(usedKeys.length, 2);
    assert.notEqual(usedKeys[0], usedKeys[1]);
    assert.equal(capturedBody?.["model"], "openrouter/free");
    assert.equal(capturedHeaders?.get("X-Title"), "Tinat Research Platform");
    assert.ok(capturedHeaders?.get("HTTP-Referer")?.startsWith("http"));
    assert.equal(response.content, "OpenRouter response");
    assert.equal(response.modelUsed, "google/gemma-4-31b-it:free");
    assert.equal(response.tokensUsed, 42);

    saveAndClearKeys();
    assert.equal(isAIModelConfigured(model.id), false);
    await assert.rejects(
      provider.chat([{ role: "user", content: "Hello" }], {
        model: model.modelCode,
      }),
      (error: unknown) =>
        error instanceof AIProviderError &&
        error.code === "OPENROUTER_API_KEY_NOT_CONFIGURED"
    );
  } finally {
    globalThis.fetch = originalFetch;
    restoreKeys(savedKeys);
  }
});

test("streams deltas via OpenRouterProvider.chatStream and skips SSE keep-alives", async () => {
  const originalFetch = globalThis.fetch;
  const savedKeys = saveAndClearKeys();
  process.env.OPENROUTER_API_KEY = "or-stream-test";

  const ssePayload = [
    ": OPENROUTER PROCESSING\n\n",
    'data: {"model":"google/gemma-4-31b-it:free","choices":[{"delta":{"content":"Hi "}}]}\n\n',
    'data: {"model":"google/gemma-4-31b-it:free","choices":[{"delta":{"content":"there"}}]}\n\n',
    'data: {"model":"google/gemma-4-31b-it:free","choices":[],"usage":{"total_tokens":19}}\n\n',
    "data: [DONE]\n\n",
  ].join("");

  globalThis.fetch = async () =>
    new Response(ssePayload, {
      status: 200,
      headers: { "Content-Type": "text/event-stream" },
    });

  try {
    const provider = new OpenRouterProvider();
    const chunks = [];
    for await (const chunk of provider.chatStream(
      [{ role: "user", content: "Hi" }],
      { model: "openrouter/free" }
    )) {
      chunks.push(chunk);
    }

    assert.deepEqual(
      chunks.filter((c) => c.delta).map((c) => c.delta),
      ["Hi ", "there"]
    );
    const finalChunk = chunks.at(-1);
    assert.equal(finalChunk?.done, true);
    assert.equal(finalChunk?.modelUsed, "google/gemma-4-31b-it:free");
    assert.equal(finalChunk?.tokensUsed, 19);
  } finally {
    globalThis.fetch = originalFetch;
    restoreKeys(savedKeys);
  }
});

test("handles OpenRouter mid-stream errors and 404/413 HTTP errors", async () => {
  const originalFetch = globalThis.fetch;
  const savedKeys = saveAndClearKeys();
  process.env.OPENROUTER_API_KEY = "or-error-test";

  try {
    const provider = new OpenRouterProvider();

    globalThis.fetch = async () =>
      new Response(
        'data: {"error":{"code":429,"message":"Rate limit exceeded"}}\n\n',
        { status: 200, headers: { "Content-Type": "text/event-stream" } }
      );
    await assert.rejects(
      async () => {
        for await (const _chunk of provider.chatStream(
          [{ role: "user", content: "Hi" }],
          { model: "openrouter/free" }
        )) {
          // consume stream
        }
      },
      (error: unknown) =>
        error instanceof AIProviderError && error.code === "OPENROUTER_RATE_LIMITED"
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: 404, message: "No endpoints found for requested model" },
        }),
        { status: 404, headers: { "Content-Type": "application/json" } }
      );
    await assert.rejects(
      provider.chat([{ role: "user", content: "Hi" }], {
        model: "openrouter/free",
      }),
      (error: unknown) =>
        error instanceof AIProviderError &&
        error.code === "OPENROUTER_MODEL_UNAVAILABLE"
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          error: { code: "context_length_exceeded", message: "Prompt is too long" },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    await assert.rejects(
      provider.chat([{ role: "user", content: "Very long prompt" }], {
        model: "openrouter/free",
      }),
      (error: unknown) =>
        error instanceof AIProviderError &&
        error.code === "OPENROUTER_REQUEST_TOO_LARGE"
    );
  } finally {
    globalThis.fetch = originalFetch;
    restoreKeys(savedKeys);
  }
});
