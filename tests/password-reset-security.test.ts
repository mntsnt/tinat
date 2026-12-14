import test from "node:test";
import assert from "node:assert/strict";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
} from "../lib/passwordResetTokens";
import { isSessionVersionCurrent } from "../lib/sessionVersion";

test("password reset tokens are random and stored as one-way hashes", () => {
  const firstToken = createPasswordResetToken();
  const secondToken = createPasswordResetToken();

  assert.equal(firstToken.length, 43);
  assert.notEqual(firstToken, secondToken);
  assert.match(hashPasswordResetToken(firstToken), /^[a-f0-9]{64}$/);
  assert.notEqual(hashPasswordResetToken(firstToken), firstToken);
  assert.equal(hashPasswordResetToken(firstToken), hashPasswordResetToken(firstToken));
});

test("password resets invalidate old sessions without expiring legacy sessions beforehand", () => {
  assert.equal(isSessionVersionCurrent(undefined, 0), true);
  assert.equal(isSessionVersionCurrent(undefined, 1), false);
  assert.equal(isSessionVersionCurrent(4, 4), true);
  assert.equal(isSessionVersionCurrent(3, 4), false);
  assert.equal(isSessionVersionCurrent("4", 4), false);
});
