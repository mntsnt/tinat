import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = path.resolve(__dirname, "..");
const read = (relativePath: string) =>
  fs.readFileSync(path.join(ROOT, relativePath), "utf8");

test("dashboard shells provide skip-to-content targets", () => {
  for (const relativePath of [
    "app/participant/ParticipantLayoutShell.tsx",
    "app/researcher/ResearcherLayoutShell.tsx",
    "app/collector/CollectorLayoutShell.tsx",
    "app/admin/AdminLayoutShell.tsx",
  ]) {
    assert.match(read(relativePath), /id="main-content"/);
  }
  assert.match(read("app/layout.tsx"), /href="#main-content"/);
});

test("global search and notifications have mobile entrypoints", () => {
  const sidebar = read("app/components/layout/Sidebar.tsx");
  const topNav = read("app/components/layout/DashboardTopNav.tsx");
  const globalSearch = read("app/components/layout/GlobalSearch.tsx");

  assert.match(sidebar, /<GlobalSearch\s*\/>/);
  assert.match(topNav, /<GlobalSearch\s*\/>/);
  assert.match(globalSearch, /aria-label="Search"/);
  assert.match(globalSearch, /Ctrl K/);
});

test("core export routes expose consistent provenance headers", () => {
  for (const relativePath of [
    "app/api/studies/[id]/export/route.ts",
    "app/api/studies/[id]/export/excel/route.ts",
    "app/api/studies/[id]/export/r/route.ts",
    "app/api/studies/[id]/export/stata/route.ts",
    "app/api/studies/[id]/export/spss/route.ts",
  ]) {
    const content = read(relativePath);
    assert.match(content, /X-Tinat-Export-Format/);
    assert.match(content, /X-Tinat-Exported-At/);
    assert.match(content, /X-Tinat-Study-Id/);
    assert.match(content, /X-Tinat-Export-Rows/);
  }
});

test("notification center and API support mark-all-read", () => {
  assert.match(
    read("app/components/notifications/NotificationsCenter.tsx"),
    /markAllRead/,
  );
  assert.match(read("app/api/notifications/route.ts"), /markAllRead/);
});
