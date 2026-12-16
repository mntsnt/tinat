import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  getTelebirrRecipient,
  isTelebirrPaymentMethod,
  normalizeTelebirrPhone,
} from "../lib/payments/telebirr";
import { evaluateVerifyEtPayment } from "../lib/payments/verifyEtPayment";
import { evaluateCollectorFundingResult } from "../lib/payments/collectorFunding";

describe("Telebirr-only payment configuration", () => {
  test("normalizes Ethiopian Telebirr numbers and rejects invalid values", () => {
    assert.equal(normalizeTelebirrPhone("09 7606 5993"), "0976065993");
    assert.equal(normalizeTelebirrPhone("+251976065993"), "0976065993");
    assert.equal(normalizeTelebirrPhone("251976065993"), "0976065993");
    assert.equal(normalizeTelebirrPhone("+251 71 234 5678"), "0712345678");
    assert.equal(normalizeTelebirrPhone("12345"), null);
  });

  test("requires a configured recipient name and valid phone number", () => {
    assert.equal(getTelebirrRecipient({}), null);
    assert.equal(
      getTelebirrRecipient({
        TELEBIRR_RECIPIENT_NAME: "Tinat Research",
        TELEBIRR_RECIPIENT_NUMBER: "0912345678",
      })?.phone,
      "0912345678"
    );
    assert.equal(
      getTelebirrRecipient({
        TELEBIRR_RECIPIENT_NAME: "Tinat Research",
        TELEBIRR_RECIPIENT_NUMBER: "not-a-phone",
      }),
      null
    );
  });

  test("accepts only Telebirr as a payment method", () => {
    assert.equal(isTelebirrPaymentMethod("telebirr"), true);
    assert.equal(isTelebirrPaymentMethod(" Telebirr "), true);
    assert.equal(isTelebirrPaymentMethod("cbe"), false);
    assert.equal(isTelebirrPaymentMethod(undefined), false);
  });
});

describe("Verify.et ETB payment decisions", () => {
  test("requires successful verification, exact amount, ETB currency, and the Tinat settlement account", () => {
    const verified = {
      processingStatus: "completed",
      verified: true,
      status: "success",
      amount: "123.45",
      currency: "ETB",
      settlementAccountMatch: { matched: true },
    };

    assert.equal(evaluateVerifyEtPayment(verified, 12345, "study funding amount").status, "SUCCESS");
    assert.equal(
      evaluateVerifyEtPayment({ ...verified, amount: "123.44" }, 12345, "study funding amount").status,
      "FAILED"
    );
    assert.equal(
      evaluateVerifyEtPayment({ ...verified, currency: "USD" }, 12345, "study funding amount").status,
      "FAILED"
    );
    assert.equal(
      evaluateVerifyEtPayment({
        ...verified,
        settlementAccountMatch: { matched: false },
      }, 12345, "study funding amount").status,
      "FAILED"
    );
  });

  test("keeps collector-budget verification on the shared exact-match rules", () => {
    const decision = evaluateCollectorFundingResult({
      processingStatus: "completed",
      verified: true,
      status: "success",
      amount: "50.00",
      currency: "ETB",
      settlementAccountMatch: { matched: true },
    }, 5000);

    assert.equal(decision.status, "VERIFIED");
    assert.equal(decision.verifiedAmountCents, 5000);
  });
});
