import assert from "node:assert/strict";
import test from "node:test";
import {
  escapeTelegramHtml,
  verifyTelegramWebhookSecret,
} from "../lib/telegram";

test("escapeTelegramHtml escapes HTML special characters safely", () => {
  assert.equal(
    escapeTelegramHtml(`Study <A & B> "Test"`),
    "Study &lt;A &amp; B&gt; &quot;Test&quot;"
  );
});

test("verifyTelegramWebhookSecret enforces exact secret header match and rejects unset secret", () => {
  const previous = process.env.TELEGRAM_WEBHOOK_SECRET;
  try {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    assert.equal(verifyTelegramWebhookSecret("anything"), false);

    process.env.TELEGRAM_WEBHOOK_SECRET = "super-secret-token-123";
    assert.equal(verifyTelegramWebhookSecret(null), false);
    assert.equal(verifyTelegramWebhookSecret("wrong-secret"), false);
    assert.equal(verifyTelegramWebhookSecret("super-secret-token-12"), false);
    assert.equal(verifyTelegramWebhookSecret("super-secret-token-123"), true);
  } finally {
    if (previous === undefined) {
      delete process.env.TELEGRAM_WEBHOOK_SECRET;
    } else {
      process.env.TELEGRAM_WEBHOOK_SECRET = previous;
    }
  }
});
