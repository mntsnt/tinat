import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  digestWindowStartFromDescription,
  formatDigestActivity,
} from "@/lib/email/digestWindow";

describe("weekly study digest retry window", () => {
  it("preserves the original publication cutoff in activity descriptions", () => {
    const windowStart = new Date("2026-12-01T06:00:00.000Z");
    const description = formatDigestActivity(
      "Scheduled public study digest delivery failed",
      2,
      windowStart
    );

    assert.equal(
      digestWindowStartFromDescription(description)?.toISOString(),
      windowStart.toISOString()
    );
  });

  it("returns null for legacy or malformed descriptions", () => {
    assert.equal(digestWindowStartFromDescription("Old digest marker"), null);
    assert.equal(
      digestWindowStartFromDescription("windowStart=not-a-date"),
      null
    );
  });
});
