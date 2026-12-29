import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  parseNonNegativeNumber,
  sanitizeNonNegativeNumberInput,
} from "../lib/nonNegativeNumber";

const ROOT = path.resolve(__dirname, "..");

test("parseNonNegativeNumber accepts 0 and positive decimals/strings and rejects negative or invalid values", () => {
  assert.equal(parseNonNegativeNumber(0), 0);
  assert.equal(parseNonNegativeNumber(-0), 0);
  assert.equal(parseNonNegativeNumber(7.5), 7.5);
  assert.equal(parseNonNegativeNumber("0"), 0);
  assert.equal(parseNonNegativeNumber(" 8.25 "), 8.25);

  assert.equal(parseNonNegativeNumber(-1), null);
  assert.equal(parseNonNegativeNumber("-8"), null);
  assert.equal(parseNonNegativeNumber("-0.5"), null);
  assert.equal(parseNonNegativeNumber(Number.NaN), null);
  assert.equal(parseNonNegativeNumber(Number.POSITIVE_INFINITY), null);
  assert.equal(parseNonNegativeNumber(""), null);
  assert.equal(parseNonNegativeNumber("abc"), null);
  assert.equal(parseNonNegativeNumber(null), null);
  assert.equal(parseNonNegativeNumber(undefined), null);
});

test("sanitizeNonNegativeNumberInput strips negative signs while preserving decimals and empty values", () => {
  assert.equal(sanitizeNonNegativeNumberInput(""), "");
  assert.equal(sanitizeNonNegativeNumberInput("-"), "");
  assert.equal(sanitizeNonNegativeNumberInput("-8"), "8");
  assert.equal(sanitizeNonNegativeNumberInput("7.5"), "7.5");
  assert.equal(sanitizeNonNegativeNumberInput("0"), "0");
});

test("forms and study submission routes and UI inputs enforce non-negative NUMBER answers", () => {
  const formUi = fs.readFileSync(path.join(ROOT, "app", "f", "[id]", "page.tsx"), "utf8");
  assert.match(formUi, /sanitizeNonNegativeNumberInput/);
  assert.match(formUi, /parseNonNegativeNumber/);
  assert.match(formUi, /min=\{0\}/);

  const formApi = fs.readFileSync(
    path.join(ROOT, "app", "api", "f", "[id]", "submit", "route.ts"),
    "utf8"
  );
  assert.match(formApi, /parseNonNegativeNumber/);

  const studyUi = fs.readFileSync(
    path.join(ROOT, "app", "participant", "studies", "[id]", "StudyQuestionnaire.tsx"),
    "utf8"
  );
  assert.match(studyUi, /sanitizeNonNegativeNumberInput/);
  assert.match(studyUi, /parseNonNegativeNumber/);
  assert.match(studyUi, /min=\{0\}/);

  const studyApi = fs.readFileSync(
    path.join(ROOT, "app", "api", "studies", "[id]", "submit", "route.ts"),
    "utf8"
  );
  assert.match(studyApi, /parseNonNegativeNumber/);

  const collectorUi = fs.readFileSync(
    path.join(ROOT, "app", "collector", "studies", "[id]", "collect", "page.tsx"),
    "utf8"
  );
  assert.match(collectorUi, /sanitizeNonNegativeNumberInput/);
  assert.match(collectorUi, /parseNonNegativeNumber/);
  assert.match(collectorUi, /min=\{0\}/);

  const collectorApi = fs.readFileSync(
    path.join(ROOT, "app", "api", "studies", "[id]", "responses", "route.ts"),
    "utf8"
  );
  assert.match(collectorApi, /parseNonNegativeNumber/);
});

test("number inputs prevent scroll-wheel, arrow-key, and spinner accidental changes", () => {
  const clientShell = fs.readFileSync(
    path.join(ROOT, "app", "components", "layout", "ClientShell.tsx"),
    "utf8"
  );
  assert.match(clientShell, /target\.type === "number"/);
  assert.match(clientShell, /addEventListener\("wheel", handleWheel, \{ passive: false \}\)/);

  const globalsCss = fs.readFileSync(path.join(ROOT, "app", "globals.css"), "utf8");
  assert.match(globalsCss, /::-webkit-inner-spin-button/);
  assert.match(globalsCss, /-moz-appearance:\s*textfield/);

  for (const rel of [
    ["app", "f", "[id]", "page.tsx"],
    ["app", "participant", "studies", "[id]", "StudyQuestionnaire.tsx"],
    ["app", "collector", "studies", "[id]", "collect", "page.tsx"],
  ]) {
    const content = fs.readFileSync(path.join(ROOT, ...rel), "utf8");
    assert.match(content, /onWheel=\{\(e\) => e\.currentTarget\.blur\(\)\}/);
    assert.match(content, /ArrowUp/);
    assert.match(content, /ArrowDown/);
  }
});
