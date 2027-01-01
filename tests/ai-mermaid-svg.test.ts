import assert from "node:assert/strict";
import test from "node:test";
import {
  parseMermaidFlowchart,
  renderMermaidFlowchartSvg,
} from "../lib/ai/mermaidSvg";

test("parseMermaidFlowchart parses CONSORT study diagram with labeled edges and diamonds", () => {
  const consort = `graph TD
    A[Assessed for eligibility: N=500] --> B{Inclusion Criteria}
    B -- Excluded: n=50 --> C[Did not meet criteria: n=30]
    B -- Excluded: n=20 --> D[Declined to participate]
    B --> E[Enrolled in Study: n=450]
    E --> F[Group A - Intervention: n=225]
    E --> G[Group B - Control: n=225]
    F --> H[Completed Study: n=210]
    F -- Lost to follow-up --> I[n=15]
    G --> J[Completed Study: n=215]
    G -- Lost to follow-up --> K[n=10]`;

  const parsed = parseMermaidFlowchart(consort);
  assert.ok(parsed);
  assert.equal(parsed.direction, "TD");
  assert.equal(parsed.nodes.length, 11);
  assert.equal(parsed.edges.length, 10);
  assert.equal(parsed.nodes.find((n) => n.id === "B")?.shape, "diamond");
  assert.equal(
    parsed.edges.find((e) => e.from === "B" && e.to === "C")?.label,
    "Excluded: n=50"
  );

  const lightSvg = renderMermaidFlowchartSvg(parsed, false);
  const darkSvg = renderMermaidFlowchartSvg(parsed, true);
  assert.match(lightSvg, /<svg/);
  assert.match(lightSvg, /#ecfdf5/);
  assert.match(lightSvg, /Assessed for eligibility:/);
  assert.match(lightSvg, /N=500/);
  assert.match(lightSvg, /Lost to follow-up/);
  assert.match(lightSvg, /Excluded: n=50/);
  assert.match(darkSvg, /#063b2f/);
  assert.match(darkSvg, /#f4f4f5/);
});

test("parseMermaidFlowchart handles LR direction, pipe labels, and rejects unsupported syntax", () => {
  const lr = `flowchart LR
    Start([Survey Link]) -->|Yes| FollowUp(Follow-up Q)
    Start -->|No| Done((End))`;
  const parsed = parseMermaidFlowchart(lr);
  assert.ok(parsed);
  assert.equal(parsed.direction, "LR");
  assert.equal(parsed.nodes[0].shape, "stadium");
  assert.equal(parsed.edges[0].label, "Yes");

  assert.equal(parseMermaidFlowchart("gantt\n  title Test"), null);
  assert.equal(parseMermaidFlowchart(""), null);
});

test("renderMermaidFlowchartSvg formats inline bold/italic/br tags and strips raw HTML safely", () => {
  const diagram = `graph TD
    A(["<b>Recruitment Phase</b><br/>Social Media, Clinics, &amp; Referrals"]) --> B["<b>Excluded</b><br/>n = ? Did not meet criteria<br/><i>Declined</i><script>alert(1)</script>"]
    B -- "<b>Group A</b>" --> C{"<b>Allocation</b>"}`;

  const parsed = parseMermaidFlowchart(diagram);
  assert.ok(parsed);
  const svg = renderMermaidFlowchartSvg(parsed, false);

  assert.equal(svg.includes("&lt;b&gt;"), false);
  assert.equal(svg.includes("&lt;/b&gt;"), false);
  assert.equal(svg.includes("&lt;br/&gt;"), false);
  assert.equal(svg.includes("<script>"), false);
  assert.equal(svg.includes("alert(1)"), false);
  assert.match(svg, /<tspan font-weight="700">Recruitment Phase<\/tspan>/);
  assert.match(svg, /Social Media, Clinics, &amp;/);
  assert.match(svg, />Referrals</);
  assert.match(svg, /<tspan font-style="italic">Declined<\/tspan>/);
  assert.match(svg, /<tspan font-weight="700">Allocation<\/tspan>/);
  assert.match(svg, />Group A</);
});

test("handles Amharic labels, entity-encoded <br/>, spaced tags, and math inequalities", () => {
  const diagram = `graph TD
    A["የተጠናቀቁ ምላሾች ተሰብስበዋል &lt;br/&gt; n = 7 (14% የማጠናቀቂያ መጠን)"] --> B["p < 0.05 and score > 10 < br / > Significant"]`;

  const parsed = parseMermaidFlowchart(diagram);
  assert.ok(parsed);
  const svg = renderMermaidFlowchartSvg(parsed, true);

  assert.equal(svg.includes("&lt;br/&gt;"), false);
  assert.equal(svg.includes("&lt; br / &gt;"), false);
  assert.match(svg, /Menbere/);
  assert.match(svg, /Noto Sans Ethiopic/);
  assert.match(svg, /የተጠናቀቁ ምላሾች ተሰብስበዋል/);
  assert.match(svg, /n = 7 \(14% የማጠናቀቂያ መጠን\)/);
  assert.match(svg, /p &lt; 0\.05 and score &gt; 10/);
  assert.match(svg, />Significant</);
});
