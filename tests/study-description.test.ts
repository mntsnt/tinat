import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import { StudyDescription } from "@/app/components/ui/StudyDescription";

describe("study description rendering", () => {
  it("renders citation Markdown as formatted text and a safe external link", () => {
    const markup = renderToStaticMarkup(
      createElement(StudyDescription, {
        content:
          '---\n\n**Grounded in Scientific Literature:**\n"Study title" by Authors.\n\nhttps://pubmed.ncbi.nlm.nih.gov/12345/',
      })
    );

    assert.match(markup, /<strong>Grounded in Scientific Literature:<\/strong>/);
    assert.match(
      markup,
      /<a href="https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/12345\/" target="_blank" rel="noopener noreferrer"/
    );
    assert.doesNotMatch(markup, /\*\*|---/);
  });
});
