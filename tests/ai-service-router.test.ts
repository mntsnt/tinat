import assert from "node:assert/strict";
import test from "node:test";
import {
  AI_ROUTING_CHAINS,
  AIRouterExhaustedError,
  generateAIResponse,
  sanitizeMessagesForExternalAI,
  sanitizeTextForExternalAI,
  type AIRouterDependencies,
  type AIRouterProviderId,
} from "../lib/ai/aiService";

type MockClient = NonNullable<NonNullable<AIRouterDependencies["clients"]>[AIRouterProviderId]>;

function mockClient(
  handler: (params: Record<string, unknown>) => Promise<{
    model?: string;
    choices: Array<{ message: { content: string | null } }>;
  }>
): MockClient {
  return {
    chat: {
      completions: {
        create: handler,
      },
    },
  } as unknown as MockClient;
}

test("sanitizes emails, Ethiopian phones, and long IDs without altering stats", () => {
  const raw =
    "Participant john.doe@example.com (+251911223344 or 0912345678), ID 123456789012, N=450, p=0.003, 2024-04-15, mean=6.42";
  const clean = sanitizeTextForExternalAI(raw);

  assert.equal(clean.includes("john.doe@example.com"), false);
  assert.equal(clean.includes("251911223344"), false);
  assert.equal(clean.includes("0912345678"), false);
  assert.equal(clean.includes("123456789012"), false);
  assert.ok(clean.includes("[EMAIL_REDACTED]"));
  assert.ok(clean.includes("[PHONE_REDACTED]"));
  assert.ok(clean.includes("[ID_REDACTED]"));
  assert.ok(clean.includes("N=450"));
  assert.ok(clean.includes("p=0.003"));
  assert.ok(clean.includes("2024-04-15"));
  assert.ok(clean.includes("mean=6.42"));
});

test("fails over across Gemini -> Groq -> OpenRouter on 429/503/timeout", async () => {
  const calls: Array<{ provider: string; model: string }> = [];

  const result = await generateAIResponse(
    {
      taskType: "general",
      messages: [{ role: "user", content: "Summarize findings for a@b.com" }],
      maxTokens: 512,
    },
    {
      clients: {
        GEMINI: mockClient(async (params) => {
          calls.push({ provider: "GEMINI", model: String(params.model) });
          const err = Object.assign(new Error("Rate limited"), { status: 429 });
          throw err;
        }),
        GROQ: mockClient(async (params) => {
          calls.push({ provider: "GROQ", model: String(params.model) });
          assert.equal(params.max_completion_tokens, 512);
          assert.equal(params.reasoning_effort, "low");
          const err = Object.assign(new Error("Service unavailable"), { status: 503 });
          throw err;
        }),
        OPENROUTER: mockClient(async (params) => {
          calls.push({ provider: "OPENROUTER", model: String(params.model) });
          const sentText = JSON.stringify(params.messages);
          assert.equal(sentText.includes("a@b.com"), false);
          return {
            model: "z-ai/glm-5.3:free",
            choices: [{ message: { content: "  Fallback summary  " } }],
          };
        }),
      },
    }
  );

  assert.deepEqual(calls, [
    { provider: "GEMINI", model: AI_ROUTING_CHAINS.general[0].model },
    { provider: "GROQ", model: AI_ROUTING_CHAINS.general[1].model },
    { provider: "OPENROUTER", model: AI_ROUTING_CHAINS.general[2].model },
  ]);
  assert.equal(result.reply, "Fallback summary");
  assert.equal(result.provider, "OPENROUTER");
  assert.equal(result.modelUsed, "z-ai/glm-5.3:free");
});

test("uses fast and vision chains and skips missing providers", async () => {
  const visionResult = await generateAIResponse(
    {
      taskType: "vision",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Read scan for user@tinat.et" },
            { type: "image_url", image_url: { url: "data:image/png;base64,AAA=" } },
          ],
        },
      ],
    },
    {
      // GEMINI omitted — should jump straight to OpenRouter vision model
      clients: {
        OPENROUTER: mockClient(async (params) => {
          assert.equal(params.model, AI_ROUTING_CHAINS.vision[1].model);
          return {
            model: String(params.model),
            choices: [{ message: { content: "Extracted text" } }],
          };
        }),
      },
    }
  );

  assert.equal(visionResult.provider, "OPENROUTER");
  assert.equal(visionResult.reply, "Extracted text");

  const sanitized = sanitizeMessagesForExternalAI([
    {
      role: "user",
      content: [
        { type: "text", text: "Email: user@tinat.et" },
        { type: "image_url", image_url: { url: "data:image/png;base64,AAA=" } },
      ],
    },
  ]);
  assert.ok(Array.isArray(sanitized[0].content));
  const imagePart = sanitized[0].content[1];
  assert.equal(imagePart.type, "image_url");
  if (imagePart.type === "image_url") {
    assert.equal(imagePart.image_url.url, "data:image/png;base64,AAA=");
  }
});

test("throws AIRouterExhaustedError (429) when all configured providers fail", async () => {
  await assert.rejects(
    generateAIResponse(
      {
        taskType: "fast",
        messages: [{ role: "user", content: "Extract JSON" }],
      },
      {
        clients: {
          GROQ: mockClient(async () => {
            throw Object.assign(new Error("429"), { status: 429 });
          }),
        },
      }
    ),
    (err: unknown) =>
      err instanceof AIRouterExhaustedError &&
      err.statusCode === 429 &&
      err.code === "AI_PROVIDERS_EXHAUSTED"
  );

  await assert.rejects(
    generateAIResponse(
      { messages: [{ role: "user", content: "Hello" }] },
      { clients: {} }
    ),
    (err: unknown) =>
      err instanceof AIRouterExhaustedError &&
      err.statusCode === 503 &&
      err.code === "AI_NOT_CONFIGURED"
  );
});
