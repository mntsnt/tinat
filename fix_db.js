require('dotenv').config({ path: ['.env.local', '.env'] });
const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false,
  connectionTimeoutMillis: 10000,
});

async function run() {
  try {
    await pool.query('ALTER TABLE "User" ADD COLUMN "faydaVerified" BOOLEAN NOT NULL DEFAULT false;');
    console.log('Added faydaVerified');
  } catch (e) { console.log(e.message); }
  
  try {
    await pool.query('ALTER TABLE "User" ADD COLUMN "faydaFanHash" TEXT;');
    console.log('Added faydaFanHash');
  } catch (e) { console.log(e.message); }
  
  try {
    await pool.query('ALTER TABLE "User" ADD COLUMN "faydaVerifiedAt" TIMESTAMP(3);');
    console.log('Added faydaVerifiedAt');
  } catch (e) { console.log(e.message); }
  
  try {
    await pool.query('CREATE UNIQUE INDEX "User_faydaFanHash_key" ON "User"("faydaFanHash");');
    console.log('Added index');
  } catch (e) { console.log(e.message); }
}

run().finally(() => pool.end());
