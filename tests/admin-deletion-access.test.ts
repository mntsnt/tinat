import test from "node:test";
import assert from "node:assert/strict";
import { canDeletePlatformData } from "../lib/adminDeletionAccess";

test("only the designated admin email can delete platform data", () => {
  assert.equal(
    canDeletePlatformData({ email: "iammintesnot@gmail.com", role: "ADMIN" }),
    true,
  );
  assert.equal(
    canDeletePlatformData({ email: "IAmMintesnot@gmail.com", role: "ADMIN" }),
    true,
  );
  assert.equal(
    canDeletePlatformData({ email: "another-admin@example.com", role: "ADMIN" }),
    false,
  );
  assert.equal(
    canDeletePlatformData({ email: "iammintesnot@gmail.com", role: "PARTICIPANT" }),
    false,
  );
});
