export type DiagramDirection = "TD" | "LR";
export type NodeShape = "rect" | "rounded" | "diamond" | "stadium" | "circle";

export interface MermaidNode {
  id: string;
  label: string;
  shape: NodeShape;
}

export interface MermaidEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}

export interface ParsedMermaidFlowchart {
  direction: DiagramDirection;
  nodes: MermaidNode[];
  edges: MermaidEdge[];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cleanLabel(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseNodeToken(token: string): MermaidNode | null {
  const clean = token.trim();
  if (!clean) return null;

  // Stadium: id(["label"]) or id([label])
  const stadium = clean.match(/^([A-Za-z0-9_.-]+)\s*\(\[([\s\S]+?)\]\)$/);
  if (stadium) return { id: stadium[1], label: cleanLabel(stadium[2]), shape: "stadium" };

  // Circle: id((label))
  const circle = clean.match(/^([A-Za-z0-9_.-]+)\s*\(\(([\s\S]+?)\)\)$/);
  if (circle) return { id: circle[1], label: cleanLabel(circle[2]), shape: "circle" };

  // Diamond: id{label}
  const diamond = clean.match(/^([A-Za-z0-9_.-]+)\s*\{([\s\S]+?)\}$/);
  if (diamond) return { id: diamond[1], label: cleanLabel(diamond[2]), shape: "diamond" };

  // Rectangle: id[label]
  const rect = clean.match(/^([A-Za-z0-9_.-]+)\s*\[([\s\S]+?)\]$/);
  if (rect) return { id: rect[1], label: cleanLabel(rect[2]), shape: "rect" };

  // Rounded: id(label)
  const rounded = clean.match(/^([A-Za-z0-9_.-]+)\s*\(([\s\S]+?)\)$/);
  if (rounded) return { id: rounded[1], label: cleanLabel(rounded[2]), shape: "rounded" };

  // Bare node ID
  const bare = clean.match(/^([A-Za-z0-9_.-]+)$/);
  if (bare) return { id: bare[1], label: bare[1], shape: "rect" };

  return null;
}

/**
 * Parses common Mermaid flowchart/CONSORT syntax (`graph TD/LR`, `flowchart TD/LR`).
 * Returns null if the code isn't a supported flowchart syntax.
 */
export function parseMermaidFlowchart(code: string): ParsedMermaidFlowchart | null {
  const lines = code
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("%%"));

  if (lines.length === 0) return null;

  const headerMatch = lines[0].match(/^(?:graph|flowchart)\s+(TD|TB|BT|LR|RL)\b/i);
  if (!headerMatch) return null;

  const rawDir = headerMatch[1].toUpperCase();
  const direction: DiagramDirection = rawDir === "LR" || rawDir === "RL" ? "LR" : "TD";

  const nodeMap = new Map<string, MermaidNode>();
  const edges: MermaidEdge[] = [];

  const registerNode = (node: MermaidNode) => {
    const existing = nodeMap.get(node.id);
    if (!existing) {
      nodeMap.set(node.id, node);
    } else if (existing.label === existing.id && node.label !== node.id) {
      nodeMap.set(node.id, node);
    }
  };

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].replace(/;$/, "").trim();
    if (!line || /^(subgraph|end|classDef|class|style|linkStyle|click)\b/i.test(line)) {
      continue;
    }

    // Match: LEFT <arrow with optional label> RIGHT
    // Supports:
    //   A --> B
    //   A -->|label| B
    //   A -- label --> B
    //   A -.-> B  /  A -. label .-> B
    //   A ==> B
    const dashLabelMatch = line.match(
      /^(.+?)\s+(--|\.-)\s+(.+?)\s+(-->|\.->|==>)\s+(.+)$/
    );
    const arrowMatch =
      !dashLabelMatch &&
      line.match(/^(.+?)\s+(-->|\.->|==>|---)\s*(?:\|([^|]+)\|)?\s*(.+)$/);

    if (dashLabelMatch) {
      const leftNode = parseNodeToken(dashLabelMatch[1]);
      const rightNode = parseNodeToken(dashLabelMatch[5]);
      if (leftNode && rightNode) {
        registerNode(leftNode);
        registerNode(rightNode);
        edges.push({
          from: leftNode.id,
          to: rightNode.id,
          label: cleanLabel(dashLabelMatch[3]),
          dashed: dashLabelMatch[4] === ".->",
        });
        continue;
      }
    }

    if (arrowMatch) {
      const leftNode = parseNodeToken(arrowMatch[1]);
      const rightNode = parseNodeToken(arrowMatch[4]);
      if (leftNode && rightNode) {
        registerNode(leftNode);
        registerNode(rightNode);
        edges.push({
          from: leftNode.id,
          to: rightNode.id,
          label: arrowMatch[3] ? cleanLabel(arrowMatch[3]) : undefined,
          dashed: arrowMatch[2] === ".->",
        });
        continue;
      }
    }

    // Standalone node definition
    const singleNode = parseNodeToken(line);
    if (singleNode) {
      registerNode(singleNode);
    }
  }

  if (nodeMap.size === 0) return null;

  return {
    direction,
    nodes: Array.from(nodeMap.values()),
    edges,
  };
}

interface StyledSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
}

type StyledLine = StyledSpan[];

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'");
}

const HTML_TAG_PATTERN = /<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?>/g;
const SVG_FONT_FAMILY =
  "Figtree, 'Menbere', 'Noto Sans Ethiopic', system-ui, -apple-system, sans-serif";

function unescapeKnownInlineTags(raw: string): string {
  return raw
    .replace(/&#0*60;/g, "<")
    .replace(/&#0*62;/g, ">")
    .replace(/&#0*10;|&#0*13;/g, "\n")
    .replace(
      /&lt;\s*(\/?\s*(?:br|b|strong|i|em|u|small|code|p|div|li|span|font|sub|sup|hr)\b(?:(?!&gt;)[\s\S])*?\/?)\s*&gt;/gi,
      "<$1>"
    );
}

function normalizeMarkupToLines(raw: string): string {
  return unescapeKnownInlineTags(raw)
    .replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*br\b[^>]*\/?\s*>/gi, "\n")
    .replace(/<\s*hr\b[^>]*\/?\s*>/gi, "\n")
    .replace(/\\n/g, "\n")
    .replace(/<\s*li\b[^>]*>/gi, "\n• ")
    .replace(/<\s*\/\s*(?:p|div|li)\s*>/gi, "\n")
    .replace(/<\s*(?:p|div)\b[^>]*>/gi, "");
}

function stripInlineMarkup(raw: string): string {
  return decodeBasicEntities(
    normalizeMarkupToLines(raw)
      .replace(HTML_TAG_PATTERN, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/**
 * Parses Mermaid HTML-formatted node labels (`<b>`, `<strong>`, `<i>`, `<em>`, `<br/>`, `\n`)
 * including entity-encoded variants (`&lt;br/&gt;`) into safe styled lines.
 * Preserves mathematical inequalities such as `p < 0.05 and score > 10`.
 */
function parseStyledLines(raw: string, maxChars: number): StyledLine[] {
  const normalized = normalizeMarkupToLines(raw);

  const tokenRegex =
    /(<\s*\/?\s*(?:b|strong|i|em)\b[^>]*>|<\s*\/?\s*[a-zA-Z][a-zA-Z0-9-]*(?:\s[^>]*)?\/?\s*>|\n)/gi;
  const paragraphs: StyledLine[] = [[]];
  let bold = false;
  let italic = false;
  let lastIndex = 0;

  const pushText = (segment: string) => {
    if (!segment) return;
    const decoded = decodeBasicEntities(segment);
    if (!decoded) return;
    const currentLine = paragraphs[paragraphs.length - 1];
    currentLine.push({ text: decoded, bold, italic });
  };

  for (const match of normalized.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      pushText(normalized.slice(lastIndex, idx));
    }
    const token = match[0];
    const lower = token.toLowerCase();
    if (token === "\n") {
      paragraphs.push([]);
    } else if (/^<\s*(?:b|strong)\b/.test(lower)) {
      bold = true;
    } else if (/^<\s*\/\s*(?:b|strong)\s*>/.test(lower)) {
      bold = false;
    } else if (/^<\s*(?:i|em)\b/.test(lower)) {
      italic = true;
    } else if (/^<\s*\/\s*(?:i|em)\s*>/.test(lower)) {
      italic = false;
    }
    // Any other HTML tag is intentionally dropped for safety and clean display.
    lastIndex = idx + token.length;
  }
  if (lastIndex < normalized.length) {
    pushText(normalized.slice(lastIndex));
  }

  // Word-wrap each explicit paragraph while preserving bold/italic styles.
  const wrapped: StyledLine[] = [];
  for (const para of paragraphs) {
    const tokens: Array<{ word: string; bold: boolean; italic: boolean }> = [];
    for (const span of para) {
      const words = span.text.split(/\s+/).filter(Boolean);
      for (const word of words) {
        tokens.push({ word, bold: Boolean(span.bold), italic: Boolean(span.italic) });
      }
    }
    if (tokens.length === 0) continue;

    let current: StyledLine = [];
    let currentWidth = 0;
    for (const tk of tokens) {
      const wordWidth = getVisualCharCount(tk.word);
      const addition = currentWidth === 0 ? wordWidth : wordWidth + 1;
      if (currentWidth > 0 && currentWidth + addition > maxChars) {
        wrapped.push(current);
        current = [];
        currentWidth = 0;
      }
      const prev = current[current.length - 1];
      if (prev && Boolean(prev.bold) === tk.bold && Boolean(prev.italic) === tk.italic) {
        prev.text += ` ${tk.word}`;
      } else {
        current.push({
          text: currentWidth === 0 ? tk.word : ` ${tk.word}`,
          bold: tk.bold,
          italic: tk.italic,
        });
      }
      currentWidth += currentWidth === 0 ? wordWidth : wordWidth + 1;
    }
    if (current.length > 0) wrapped.push(current);
  }

  return wrapped.length > 0 ? wrapped.slice(0, 10) : [[{ text: "" }]];
}

function getVisualCharCount(text: string): number {
  let width = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    // Ethiopic glyphs (Amharic/Tigrinya) are slightly wider than average Latin characters.
    width += code >= 0x1200 && code <= 0x137f ? 1.25 : 1;
  }
  return width;
}

function getStyledLineLength(line: StyledLine): number {
  return line.reduce((sum, span) => sum + getVisualCharCount(span.text), 0);
}

/**
 * Generates a crisp, theme-aware SVG string for a parsed Mermaid flowchart.
 */
export function renderMermaidFlowchartSvg(
  parsed: ParsedMermaidFlowchart,
  isDark: boolean
): string {
  const palette = isDark
    ? {
        bg: "#141416",
        nodeFill: "#063b2f",
        nodeStroke: "#10b981",
        diamondFill: "#1c2220",
        diamondStroke: "#34d399",
        text: "#f4f4f5",
        line: "#a1a1aa",
        edgeBg: "#18181b",
        edgeText: "#e4e4e7",
      }
    : {
        bg: "#ffffff",
        nodeFill: "#ecfdf5",
        nodeStroke: "#059669",
        diamondFill: "#f4f4f5",
        diamondStroke: "#52525b",
        text: "#09090b",
        line: "#52525b",
        edgeBg: "#ffffff",
        edgeText: "#3f3f46",
      };

  // Assign layered ranks using longest-path BFS (cycle-guarded)
  const inDegree = new Map<string, number>();
  const children = new Map<string, string[]>();
  for (const n of parsed.nodes) {
    inDegree.set(n.id, 0);
    children.set(n.id, []);
  }
  for (const e of parsed.edges) {
    if (inDegree.has(e.to)) inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    children.get(e.from)?.push(e.to);
  }

  const rank = new Map<string, number>();
  const queue: string[] = [];
  for (const n of parsed.nodes) {
    if ((inDegree.get(n.id) || 0) === 0) {
      rank.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (queue.length === 0 && parsed.nodes.length > 0) {
    rank.set(parsed.nodes[0].id, 0);
    queue.push(parsed.nodes[0].id);
  }

  const maxRankCap = parsed.nodes.length;
  let head = 0;
  while (head < queue.length) {
    const id = queue[head++];
    const currentRank = rank.get(id) ?? 0;
    for (const nextId of children.get(id) || []) {
      const nextRank = Math.min(maxRankCap, currentRank + 1);
      if ((rank.get(nextId) ?? -1) < nextRank) {
        rank.set(nextId, nextRank);
        queue.push(nextId);
      }
    }
  }
  for (const n of parsed.nodes) {
    if (!rank.has(n.id)) rank.set(n.id, 0);
  }

  const layers = new Map<number, MermaidNode[]>();
  for (const n of parsed.nodes) {
    const r = rank.get(n.id) ?? 0;
    const list = layers.get(r) || [];
    list.push(n);
    layers.set(r, list);
  }

  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);

  // Measure each node using visible text only (ignoring HTML markup tags)
  const nodeBox = new Map<
    string,
    {
      x: number;
      y: number;
      w: number;
      h: number;
      lines: StyledLine[];
      hasBold: boolean;
      shape: NodeShape;
    }
  >();
  for (const n of parsed.nodes) {
    const lines = parseStyledLines(n.label, n.shape === "diamond" ? 20 : 28);
    const hasBold = lines.some((line) => line.some((span) => span.bold));
    const maxLineLen = Math.max(8, ...lines.map(getStyledLineLength));
    const baseW = Math.min(280, Math.max(138, maxLineLen * 7.8 + 38));
    const baseH = Math.max(48, lines.length * 18 + 26);
    const w = n.shape === "diamond" ? Math.round(baseW * 1.18) : baseW;
    const h = n.shape === "diamond" ? Math.round(baseH * 1.42) : baseH;
    nodeBox.set(n.id, { x: 0, y: 0, w, h, lines, hasBold, shape: n.shape });
  }

  const pad = 36;
  const siblingGap = 36;
  const layerGap = parsed.direction === "LR" ? 76 : 64;

  let totalW = 0;
  let totalH = 0;

  if (parsed.direction === "TD") {
    const layerWidths = sortedRanks.map((r) => {
      const nodes = layers.get(r) || [];
      return nodes.reduce((sum, n, i) => sum + (nodeBox.get(n.id)!.w) + (i > 0 ? siblingGap : 0), 0);
    });
    const maxLayerW = Math.max(240, ...layerWidths);
    let cursorY = pad;
    sortedRanks.forEach((r, idx) => {
      const nodes = layers.get(r) || [];
      const rowW = layerWidths[idx];
      const rowH = Math.max(...nodes.map((n) => nodeBox.get(n.id)!.h));
      let cursorX = pad + (maxLayerW - rowW) / 2;
      for (const n of nodes) {
        const box = nodeBox.get(n.id)!;
        box.x = cursorX;
        box.y = cursorY + (rowH - box.h) / 2;
        cursorX += box.w + siblingGap;
      }
      cursorY += rowH + layerGap;
    });
    totalW = maxLayerW + pad * 2;
    totalH = cursorY - layerGap + pad;
  } else {
    const layerHeights = sortedRanks.map((r) => {
      const nodes = layers.get(r) || [];
      return nodes.reduce((sum, n, i) => sum + (nodeBox.get(n.id)!.h) + (i > 0 ? siblingGap : 0), 0);
    });
    const maxLayerH = Math.max(180, ...layerHeights);
    let cursorX = pad;
    sortedRanks.forEach((r, idx) => {
      const nodes = layers.get(r) || [];
      const colH = layerHeights[idx];
      const colW = Math.max(...nodes.map((n) => nodeBox.get(n.id)!.w));
      let cursorY = pad + (maxLayerH - colH) / 2;
      for (const n of nodes) {
        const box = nodeBox.get(n.id)!;
        box.x = cursorX + (colW - box.w) / 2;
        box.y = cursorY;
        cursorY += box.h + siblingGap;
      }
      cursorX += colW + layerGap;
    });
    totalW = cursorX - layerGap + pad;
    totalH = maxLayerH + pad * 2;
  }

  const arrowMarkerId = "tinat-flow-arrow";
  const edgeEls: string[] = [];

  for (const edge of parsed.edges) {
    const a = nodeBox.get(edge.from);
    const b = nodeBox.get(edge.to);
    if (!a || !b) continue;

    let x1: number, y1: number, x2: number, y2: number;
    let d: string;
    if (parsed.direction === "TD") {
      x1 = a.x + a.w / 2;
      y1 = a.y + a.h;
      x2 = b.x + b.w / 2;
      y2 = b.y;
      const midY = (y1 + y2) / 2;
      d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${(y2 - 2).toFixed(1)}`;
    } else {
      x1 = a.x + a.w;
      y1 = a.y + a.h / 2;
      x2 = b.x;
      y2 = b.y + b.h / 2;
      const midX = (x1 + x2) / 2;
      d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${midX.toFixed(1)} ${y1.toFixed(1)}, ${midX.toFixed(1)} ${y2.toFixed(1)}, ${(x2 - 2).toFixed(1)} ${y2.toFixed(1)}`;
    }

    edgeEls.push(
      `<path d="${d}" fill="none" stroke="${palette.line}" stroke-width="1.6" ${
        edge.dashed ? 'stroke-dasharray="5 4"' : ""
      } marker-end="url(#${arrowMarkerId})" />`
    );

    if (edge.label) {
      const cleanEdgeLabel = stripInlineMarkup(edge.label);
      const lx = (x1 + x2) / 2;
      const ly = (y1 + y2) / 2;
      const labelW = Math.max(36, cleanEdgeLabel.length * 6.4 + 14);
      edgeEls.push(
        `<rect x="${(lx - labelW / 2).toFixed(1)}" y="${(ly - 10).toFixed(1)}" width="${labelW.toFixed(1)}" height="20" rx="4" fill="${palette.edgeBg}" stroke="${palette.line}" stroke-opacity="0.25" stroke-width="1" />`
      );
      edgeEls.push(
        `<text x="${lx.toFixed(1)}" y="${(ly + 3.5).toFixed(1)}" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="11" font-weight="500" fill="${palette.edgeText}">${escapeXml(cleanEdgeLabel)}</text>`
      );
    }
  }

  const nodeEls: string[] = [];
  for (const n of parsed.nodes) {
    const box = nodeBox.get(n.id)!;
    const cx = box.x + box.w / 2;
    const cy = box.y + box.h / 2;
    let shapeEl = "";

    if (box.shape === "diamond") {
      const pts = `${cx.toFixed(1)},${box.y.toFixed(1)} ${(box.x + box.w).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(box.y + box.h).toFixed(1)} ${box.x.toFixed(1)},${cy.toFixed(1)}`;
      shapeEl = `<polygon points="${pts}" fill="${palette.diamondFill}" stroke="${palette.diamondStroke}" stroke-width="1.5" />`;
    } else if (box.shape === "stadium") {
      shapeEl = `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" rx="${(box.h / 2).toFixed(1)}" fill="${palette.nodeFill}" stroke="${palette.nodeStroke}" stroke-width="1.5" />`;
    } else if (box.shape === "circle") {
      const r = Math.max(box.w, box.h) / 2;
      shapeEl = `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(r * 0.65).toFixed(1)}" fill="${palette.nodeFill}" stroke="${palette.nodeStroke}" stroke-width="1.5" />`;
    } else if (box.shape === "rounded") {
      shapeEl = `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" rx="10" fill="${palette.nodeFill}" stroke="${palette.nodeStroke}" stroke-width="1.5" />`;
    } else {
      shapeEl = `<rect x="${box.x.toFixed(1)}" y="${box.y.toFixed(1)}" width="${box.w.toFixed(1)}" height="${box.h.toFixed(1)}" rx="6" fill="${palette.nodeFill}" stroke="${palette.nodeStroke}" stroke-width="1.5" />`;
    }

    const lineHeight = 17;
    const startY = cy - ((box.lines.length - 1) * lineHeight) / 2 + 4.5;
    const baseWeight = box.hasBold ? "400" : "500";
    const textEls = box.lines
      .map((line, idx) => {
        const spans = line
          .map((span) => {
            const attrs: string[] = [];
            if (span.bold) attrs.push('font-weight="700"');
            if (span.italic) attrs.push('font-style="italic"');
            return attrs.length > 0
              ? `<tspan ${attrs.join(" ")}>${escapeXml(span.text)}</tspan>`
              : escapeXml(span.text);
          })
          .join("");
        return `<text x="${cx.toFixed(1)}" y="${(startY + idx * lineHeight).toFixed(1)}" text-anchor="middle" font-family="${SVG_FONT_FAMILY}" font-size="12.5" font-weight="${baseWeight}" fill="${palette.text}">${spans}</text>`;
      })
      .join("");

    nodeEls.push(`${shapeEl}${textEls}`);
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(totalW)}" height="${Math.ceil(totalH)}" viewBox="0 0 ${Math.ceil(totalW)} ${Math.ceil(totalH)}">
  <defs>
    <marker id="${arrowMarkerId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${palette.line}" />
    </marker>
  </defs>
  <rect width="${Math.ceil(totalW)}" height="${Math.ceil(totalH)}" fill="${palette.bg}" rx="8" />
  ${edgeEls.join("\n  ")}
  ${nodeEls.join("\n  ")}
</svg>`;
}
