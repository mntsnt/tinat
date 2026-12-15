import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAdminDeletePassword } from "../lib/adminDeletePassword";

test("admin deletion password must be configured", () => {
  const originalPassword = process.env.ADMIN_DELETE_PASSWORD;
  delete process.env.ADMIN_DELETE_PASSWORD;

  try {
    assert.equal(checkAdminDeletePassword("a valid candidate"), "not_configured");
    process.env.ADMIN_DELETE_PASSWORD = "short";
    assert.equal(checkAdminDeletePassword("short"), "not_configured");
  } finally {
    if (originalPassword === undefined) {
      delete process.env.ADMIN_DELETE_PASSWORD;
    } else {
      process.env.ADMIN_DELETE_PASSWORD = originalPassword;
    }
  }
});

test("admin deletion password accepts only the configured value", () => {
  const originalPassword = process.env.ADMIN_DELETE_PASSWORD;
  process.env.ADMIN_DELETE_PASSWORD = "test-delete-password";

  try {
    assert.equal(checkAdminDeletePassword("test-delete-password"), "valid");
    assert.equal(checkAdminDeletePassword("wrong-password"), "invalid");
    assert.equal(checkAdminDeletePassword(undefined), "missing");
  } finally {
    if (originalPassword === undefined) {
      delete process.env.ADMIN_DELETE_PASSWORD;
    } else {
      process.env.ADMIN_DELETE_PASSWORD = originalPassword;
    }
  }
});
