import test from "node:test";
import assert from "node:assert/strict";
import {
  summarizeStatusGroup,
  summarizeOverallStatus,
  type StatusComponentItem,
  type StatusGroup,
} from "../lib/status/service";

test("summarizeStatusGroup returns operational, degraded, and outage priorities", () => {
  const okItems: StatusComponentItem[] = [
    { id: "a", name: "A", target: "t", status: "operational", detail: "ok" },
    { id: "b", name: "B", target: "t", status: "operational", detail: "ok" },
  ];
  assert.equal(summarizeStatusGroup(okItems), "operational");

  const degradedItems: StatusComponentItem[] = [
    ...okItems,
    { id: "c", name: "C", target: "t", status: "degraded", detail: "warn" },
  ];
  assert.equal(summarizeStatusGroup(degradedItems), "degraded");

  const outageItems: StatusComponentItem[] = [
    ...degradedItems,
    { id: "d", name: "D", target: "t", status: "outage", detail: "down" },
  ];
  assert.equal(summarizeStatusGroup(outageItems), "outage");
});

test("summarizeOverallStatus computes headline and state from groups", () => {
  const operationalGroups: StatusGroup[] = [
    { id: "g1", name: "Core", status: "operational", items: [] },
  ];
  assert.deepEqual(summarizeOverallStatus(operationalGroups), {
    overall: "operational",
    headline: "All services are operational",
  });

  const degradedGroups: StatusGroup[] = [
    ...operationalGroups,
    { id: "g2", name: "Mail", status: "degraded", items: [] },
  ];
  assert.deepEqual(summarizeOverallStatus(degradedGroups), {
    overall: "degraded",
    headline: "Partial service degradation",
  });

  const outageGroups: StatusGroup[] = [
    ...degradedGroups,
    { id: "g3", name: "DB", status: "outage", items: [] },
  ];
  assert.deepEqual(summarizeOverallStatus(outageGroups), {
    overall: "outage",
    headline: "Service disruption detected",
  });
});
