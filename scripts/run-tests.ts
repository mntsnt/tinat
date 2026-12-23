import "dotenv/config";
import { spawnSync } from "node:child_process";
import { URL } from "node:url";
import path from "node:path";

function isAllowedTestDatabase(databaseUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    return false;
  }

  const databaseName = parsed.pathname.replace(/^\/+/, "").split("/")[0];
  const hostname = parsed.hostname.toLowerCase();
  const localHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  const ciDatabase = process.env.GITHUB_ACTIONS === "true" && databaseName === "tinat_ci";

  return ciDatabase || (localHost && (databaseName === "tinat_test" || databaseName === "tinat_ci"));
}

const databaseUrl = process.env.LOCAL_TEST_DATABASE_URL || process.env.DATABASE_URL;

if (!databaseUrl || !isAllowedTestDatabase(databaseUrl)) {
  console.error(
    "Refusing to run tests: DATABASE_URL must point to a local tinat_test/tinat_ci test database.",
  );
  console.error(
    "Set LOCAL_TEST_DATABASE_URL to a confirmed local test database, or run tests in GitHub Actions CI.",
  );
  process.exit(1);
}

process.env.DATABASE_URL = databaseUrl;

const tsxCli = path.resolve("node_modules/tsx/dist/cli.mjs");
const result = spawnSync(
  process.execPath,
  [tsxCli, "--test", "--test-concurrency=1", "tests/*.test.ts"],
  {
    stdio: "inherit",
    env: process.env,
  },
);

process.exit(result.status ?? 1);
