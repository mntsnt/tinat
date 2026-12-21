import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client";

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