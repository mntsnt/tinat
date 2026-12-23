import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client";

const isTestRun =
  process.env.npm_lifecycle_event === "test" ||
  process.argv.some((argument) => argument === "--test" || argument.includes("node:test"));

if (isTestRun) {
  let testDatabaseAllowed = false;
  try {
    const databaseUrl = new URL(process.env.LOCAL_TEST_DATABASE_URL || process.env.DATABASE_URL || "");
    const databaseName = databaseUrl.pathname.replace(/^\/+/, "").split("/")[0];
    const hostname = databaseUrl.hostname.toLowerCase();
    const localHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    testDatabaseAllowed =
      (process.env.GITHUB_ACTIONS === "true" && databaseName === "tinat_ci") ||
      (localHost && (databaseName === "tinat_test" || databaseName === "tinat_ci"));
  } catch {
    testDatabaseAllowed = false;
  }

  if (!testDatabaseAllowed) {
    throw new Error(
      "Refusing test database access: tests must use a local tinat_test/tinat_ci database or GitHub Actions tinat_ci.",
    );
  }
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  pool: Pool | undefined;
};

const poolMax = Number(process.env.PG_POOL_MAX);

const pool =
  globalForPrisma.pool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number.isFinite(poolMax) && poolMax >= 1 ? Math.floor(poolMax) : 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 20000,
  });

globalForPrisma.pool = pool;

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter: new PrismaPg(pool),
    log: ["error"],
  });

globalForPrisma.prisma = prisma;