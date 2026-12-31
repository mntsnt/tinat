"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, ExternalLink, Sparkles } from "lucide-react";
import {
  D3_PALETTES,
  prepareD3FigureData,
  type D3PaletteId,
} from "@/lib/d3FigureData";
import type { GraphColumnMapping, GraphTemplateKind } from "@/lib/graphStudyDataset";
import {
  D3FigureCanvas,
  downloadD3SvgElement,
} from "@/app/research-tools/D3FigureCanvas";

const ALLOWED_TEMPLATES = new Set<GraphTemplateKind>([
  "auto",
  "line",
  "bar",
  "grouped_bar",
  "hist",
  "box",
  "violin",
  "ci_errorbar",
  "forest",
  "bland_altman",
  "scatter",
  "pie",
  "heatmap",
  "area",
]);

function escapeCsvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function buildCsvFromArtifact(obj: Record<string, unknown>): string {
  if (typeof obj.csv === "string" && obj.csv.trim()) {
    return obj.csv.trim();
  }
  if (Array.isArray(obj.rows) && obj.rows.length > 0) {
    const first = obj.rows[0];
    if (Array.isArray(first) && Array.isArray(obj.columns)) {
      const header = obj.columns.map(escapeCsvCell).join(",");
      const body = obj.rows
        .filter((row): row is unknown[] => Array.isArray(row))
        .map((row) => row.map(escapeCsvCell).join(","));
      return [header, ...body].join("\n");
    }
    if (first && typeof first === "object" && !Array.isArray(first)) {
      const objectRows = obj.rows.filter(
        (r): r is Record<string, unknown> =>
          Boolean(r) && typeof r === "object" && !Array.isArray(r)
      );
      const headers = Array.from(
        new Set(objectRows.flatMap((row) => Object.keys(row)))
      );
      if (headers.length > 0) {
        const lines = [
          headers.map(escapeCsvCell).join(","),
          ...objectRows.map((row) => headers.map((h) => escapeCsvCell(row[h])).join(",")),
        ];
        return lines.join("\n");
      }
    }
  }
  return "";
}

export function D3ChatArtifact({
  title,
  rawJson,
}: {
  title: string;
  rawJson: string;
}) {
  const router = useRouter();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [downloading, setDownloading] = useState<"svg" | "png" | null>(null);

  const parsed = useMemo(() => {
    try {
      const obj = JSON.parse(rawJson) as Record<string, unknown>;
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
      const rawTemplate =
        typeof obj.template === "string" ? (obj.template.trim().toLowerCase() as GraphTemplateKind) : "auto";
      const template: GraphTemplateKind = ALLOWED_TEMPLATES.has(rawTemplate)
        ? rawTemplate
        : "auto";
      const csvText = buildCsvFromArtifact(obj);
      if (!csvText) return null;

      const rawPalette = typeof obj.palette === "string" ? obj.palette.trim().toLowerCase() : "emerald";
      const paletteId: D3PaletteId =
        rawPalette in D3_PALETTES ? (rawPalette as D3PaletteId) : "emerald";

      const mapping: GraphColumnMapping = {
        xCol: typeof obj.xCol === "string" ? obj.xCol : undefined,
        yCol: typeof obj.yCol === "string" ? obj.yCol : undefined,
        groupCol: typeof obj.groupCol === "string" ? obj.groupCol : undefined,
      };

      const figure = prepareD3FigureData(template, title, csvText, mapping);
      return {
        template,
        csvText,
        paletteId,
        figure,
        xLabel: typeof obj.xLabel === "string" ? obj.xLabel : undefined,
        yLabel: typeof obj.yLabel === "string" ? obj.yLabel : undefined,
      };
    } catch {
      return null;
    }
  }, [rawJson, title]);

  const [paletteId, setPaletteId] = useState<D3PaletteId>(parsed?.paletteId || "emerald");

  if (!parsed) {
    return (
      <div
        role="alert"
        className="my-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive"
      >
        Could not render the D3 figure for &ldquo;{title}&rdquo;.
      </div>
    );
  }

  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "tinat-figure";

  async function handleExport(format: "svg" | "png") {
    setDownloading(format);
    try {
      await downloadD3SvgElement(svgRef.current, slug, format, 3);
    } finally {
      setDownloading(null);
    }
  }

  function handleOpenInGraphBuilder() {
    if (!parsed) return;
    try {
      window.sessionStorage.setItem(
        "tinat_python_sandbox_prefill",
        JSON.stringify({
          title,
          csvText: parsed.csvText,
          template: parsed.template,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
    router.push("/research-tools/graph-builder?source=literature");
  }

  return (
    <section
      aria-label={title}
      className="not-prose my-4 overflow-hidden rounded-lg border border-border bg-card shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">{title}</h3>
            <p className="text-[11px] text-muted-foreground">
              Instant D3 figure · {parsed.template.replace(/_/g, " ")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Figure color palette"
            value={paletteId}
            onChange={(e) => setPaletteId(e.target.value as D3PaletteId)}
            className="h-7 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground outline-none"
          >
            {(Object.keys(D3_PALETTES) as D3PaletteId[]).map((id) => (
              <option key={id} value={id}>
                {D3_PALETTES[id].label}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleExport("svg")}
            className="inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            <Download className="h-3 w-3" />
            SVG
          </button>

          <button
            type="button"
            disabled={downloading !== null}
            onClick={() => void handleExport("png")}
            className="inline-flex h-7 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
          >
            <Download className="h-3 w-3" />
            PNG
          </button>

          <button
            type="button"
            onClick={handleOpenInGraphBuilder}
            className="inline-flex h-7 items-center gap-1 rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-2 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <ExternalLink className="h-3 w-3" />
            Graph Builder
          </button>
        </div>
      </header>

      <div className="bg-white p-2 sm:p-3">
        <D3FigureCanvas
          figure={parsed.figure}
          paletteId={paletteId}
          customTitle={title}
          customXLabel={parsed.xLabel}
          customYLabel={parsed.yLabel}
          svgRef={svgRef}
        />
      </div>
    </section>
  );
}
