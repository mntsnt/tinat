import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AcademyHeader } from "../app/academy/components/AcademyHeader";

test("AcademyHeader hides AI Assistant and Notes for unauthenticated visitors", () => {
  const html = renderToStaticMarkup(
    createElement(AcademyHeader, {
      moduleNumber: 1,
      moduleSlug: "foundations-of-clinical-research",
      lessonSlug: "what-is-clinical-research",
      lessonTitle: "What Is Clinical Research?",
      isAuthenticated: false,
      onNotesToggle: () => {},
      isNotesOpen: false,
      onAiToggle: () => {},
      isAiOpen: false,
    })
  );

  assert.doesNotMatch(html, /aria-label="Open AI study assistant"/);
  assert.doesNotMatch(html, /aria-label="Open study notes"/);
  assert.match(html, /Sign in for AI &amp; Notes/);
  assert.match(
    html,
    /\/login\?redirect=%2Facademy%2Ffoundations-of-clinical-research%2Fwhat-is-clinical-research/
  );
});

test("AcademyHeader renders AI Assistant and Notes buttons when authenticated", () => {
  const html = renderToStaticMarkup(
    createElement(AcademyHeader, {
      moduleNumber: 1,
      moduleSlug: "foundations-of-clinical-research",
      lessonSlug: "what-is-clinical-research",
      lessonTitle: "What Is Clinical Research?",
      isAuthenticated: true,
      onNotesToggle: () => {},
      isNotesOpen: false,
      onAiToggle: () => {},
      isAiOpen: false,
    })
  );

  assert.match(html, /aria-label="Open AI study assistant"/);
  assert.match(html, /aria-label="Open study notes"/);
  assert.doesNotMatch(html, /Sign in for AI &amp; Notes/);
});
