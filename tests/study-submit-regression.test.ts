import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(__dirname, "..");

test("migration relaxes Study_creditsSpent_check for FREE platform-rewarded studies while keeping FUNDED cap", () => {
  const migrationPath = path.join(
    ROOT,
    "prisma",
    "migrations",
    "20261220120000_fix_free_study_credits_spent_check",
    "migration.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");

  assert.match(sql, /DROP CONSTRAINT IF EXISTS "Study_creditsSpent_check"/);
  assert.match(
    sql,
    /ADD CONSTRAINT "Study_creditsSpent_check"\s+CHECK\s*\("fundingType" = 'FREE' OR "creditsSpent" <= "creditBudget"\)/i
  );
});

test("study submit route locks study row and enforces budget cap only on FUNDED studies", () => {
  const routeSrc = fs.readFileSync(
    path.join(ROOT, "app", "api", "studies", "[id]", "submit", "route.ts"),
    "utf8"
  );

  assert.match(routeSrc, /SELECT "id" FROM "Study" WHERE "id" = \$\{studyId\} FOR UPDATE/);
  assert.match(routeSrc, /const isFunded = currentStudy\.fundingType === "FUNDED"/);
  assert.match(routeSrc, /if \(isFunded && rewardAmount > 0\)/);
  assert.match(routeSrc, /BUDGET_EXCEEDED/);
});

test("participant pages filter availability and history by submitted responses rather than consent links", () => {
  const files = [
    path.join(ROOT, "app", "participant", "page.tsx"),
    path.join(ROOT, "app", "participant", "studies", "page.tsx"),
    path.join(ROOT, "app", "participant", "history", "page.tsx"),
    path.join(ROOT, "app", "participant", "wallet", "page.tsx"),
  ];

  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.match(src, /getCompletedStudyLinksForUser/);
  }

  const dashboardSrc = fs.readFileSync(files[0], "utf8");
  assert.match(dashboardSrc, /s\.fundingType !== "FUNDED"/);
});

test("forms PATCH protects collected answers and offline queues are scoped per resource", () => {
  const formPatchSrc = fs.readFileSync(
    path.join(ROOT, "app", "api", "forms", "[id]", "route.ts"),
    "utf8"
  );
  assert.match(formPatchSrc, /hasResponses && serializedExisting !== serializedIncoming/);

  const publicFormSrc = fs.readFileSync(
    path.join(ROOT, "app", "f", "[id]", "page.tsx"),
    "utf8"
  );
  assert.match(publicFormSrc, /item\.kind === "form" && item\.url === `\/api\/f\/\$\{formId\}\/submit`/);

  const collectSrc = fs.readFileSync(
    path.join(ROOT, "app", "collector", "studies", "[id]", "collect", "page.tsx"),
    "utf8"
  );
  assert.match(collectSrc, /item\.kind === "study" && item\.url === `\/api\/studies\/\$\{params\.id\}\/responses`/);

  const askPatchSrc = fs.readFileSync(
    path.join(ROOT, "app", "api", "ask", "questions", "[id]", "route.ts"),
    "utf8"
  );
  assert.match(askPatchSrc, /Answer text cannot be empty/);
});
