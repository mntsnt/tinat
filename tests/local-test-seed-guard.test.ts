import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { requireLocalTestDatabaseUrl } from "../scripts/localTestSeedGuard";

const validEnvironment = {
  APP_ENV: "local-test",
  RUN_LOCAL_TEST_SEED: "YES",
  LOCAL_TEST_DATABASE_URL:
    "postgresql://postgres:postgres@localhost:5432/tinat_test",
};

describe("local synthetic seed database guard", () => {
  it("accepts only the explicitly confirmed localhost test database", () => {
    assert.equal(
      requireLocalTestDatabaseUrl(validEnvironment),
      validEnvironment.LOCAL_TEST_DATABASE_URL
    );
  });

  it("requires explicit local-test confirmation", () => {
    assert.throws(
      () =>
        requireLocalTestDatabaseUrl({
          ...validEnvironment,
          RUN_LOCAL_TEST_SEED: undefined,
        }),
      /RUN_LOCAL_TEST_SEED/
    );
  });

  it("rejects remote database hosts", () => {
    assert.throws(
      () =>
        requireLocalTestDatabaseUrl({
          ...validEnvironment,
          LOCAL_TEST_DATABASE_URL:
            "postgresql://user:password@db.example.com:5432/tinat_test",
        }),
      /localhost/
    );
  });

  it("rejects local databases not named tinat_test", () => {
    assert.throws(
      () =>
        requireLocalTestDatabaseUrl({
          ...validEnvironment,
          LOCAL_TEST_DATABASE_URL:
            "postgresql://postgres:postgres@localhost:5432/tinat",
        }),
      /tinat_test/
    );
  });
});
