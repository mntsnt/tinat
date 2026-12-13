import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTelebirrNumber } from "../lib/payments/collectorWithdrawals";

test("normalizeTelebirrNumber accepts valid 09/07 and +251 formats", () => {
  assert.equal(normalizeTelebirrNumber("0912345678"), "0912345678");
  assert.equal(normalizeTelebirrNumber("0712345678"), "0712345678");
  assert.equal(normalizeTelebirrNumber("+251 912-345-678"), "0912345678");
  assert.equal(normalizeTelebirrNumber("251712345678"), "0712345678");
});

test("normalizeTelebirrNumber rejects invalid phone formats", () => {
  assert.equal(normalizeTelebirrNumber(""), null);
  assert.equal(normalizeTelebirrNumber("0812345678"), null);
  assert.equal(normalizeTelebirrNumber("0912345"), null);
  assert.equal(normalizeTelebirrNumber("+12025550123"), null);
  assert.equal(normalizeTelebirrNumber(null), null);
});
