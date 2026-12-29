import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isPlaceholderUser } from "../lib/users/registeredUsers";

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

test("isPlaceholderUser flags guest and coded placeholders while preserving real accounts", () => {
  assert.equal(
    isPlaceholderUser({
      email: "guest_1798365768475_dwlf7b@guest.tinat.app",
      passwordHash: "GUEST_USER_NO_LOGIN",
    }),
    true
  );
  assert.equal(
    isPlaceholderUser({
      email: "anon-12345@tinat.app",
      passwordHash: "NONE",
    }),
    true
  );
  assert.equal(
    isPlaceholderUser({
      email: "someone@guest.tinat.app",
      passwordHash: "$2b$12$hashedvalue",
    }),
    true
  );
  assert.equal(
    isPlaceholderUser({
      email: "anon-custom@tinat.app",
      passwordHash: "$2b$12$hashedvalue",
    }),
    true
  );

  assert.equal(
    isPlaceholderUser({
      email: "researcher@university.edu.et",
      passwordHash: "$2b$12$hashedvalue",
    }),
    false
  );
  assert.equal(
    isPlaceholderUser({
      email: "participant@tinat.app",
      passwordHash: "$2b$12$hashedvalue",
    }),
    false
  );
});

test("Guest form, field submission, batch sync, and Tinat Ask routes never create User accounts", () => {
  const submissionRoutes = [
    "app/api/f/[id]/submit/route.ts",
    "app/api/studies/[id]/responses/route.ts",
    "app/api/submissions/batch/route.ts",
    "app/api/ask/submit/route.ts",
  ];

  for (const routePath of submissionRoutes) {
    const src = readRepoFile(routePath);
    assert.equal(
      /\.user\.create\b/.test(src),
      false,
      `${routePath} must not create User rows for non-signup respondents`
    );
    assert.equal(
      /GUEST_USER_NO_LOGIN|@guest\.tinat\.app|"Coded Participant"|anon-\$\{/.test(src),
      false,
      `${routePath} must not synthesize placeholder User identities`
    );
  }

  // Verify guest form & field routes generate respondent codes directly
  assert.match(readRepoFile("app/api/f/[id]/submit/route.ts"), /generateRespondentCode\(\)/);
  assert.match(readRepoFile("app/api/studies/[id]/responses/route.ts"), /generateRespondentCode\(\)/);
  assert.match(readRepoFile("app/api/submissions/batch/route.ts"), /generateRespondentCode\(\)/);
});

test("Platform user counts and admin user queries apply REGISTERED_USER_WHERE", () => {
  const guardedFiles = [
    "app/page.tsx",
    "app/admin/page.tsx",
    "app/admin/users/page.tsx",
    "app/api/admin/users/route.ts",
    "app/api/admin/dashboard/stats/route.ts",
    "app/api/search/route.ts",
    "lib/ai/admin-platform-intelligence.ts",
  ];

  for (const filePath of guardedFiles) {
    const src = readRepoFile(filePath);
    assert.match(
      src,
      /REGISTERED_USER_WHERE/,
      `${filePath} must filter user queries by REGISTERED_USER_WHERE`
    );
  }
});
