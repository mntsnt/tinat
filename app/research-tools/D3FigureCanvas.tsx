"use client";

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { AlertCircle } from "lucide-react";
import {
  D3_PALETTES,
  type D3PaletteId,
  type D3PreparedFigure,
} from "@/lib/d3FigureData";

interface TooltipState {
  x: number;
  y: number;
  title: string;
  lines: string[];
}

function truncateLabel(text: string, maxLen = 22): string {
  const s = String(text ?? "");
  return s.length > maxLen ? `${s.slice(0, maxLen - 1)}…` : s;
}

function formatNum(n: number): string {
  if (Math.abs(n) >= 100 || Number.isInteger(n)) return String(Math.round(n * 100) / 100);
  return n.toFixed(2);
}

/**
 * Exports a rendered SVG element cleanly as either vector SVG or high-DPI 3x PNG.
 */
export async function downloadD3SvgElement(
  svgEl: SVGSVGElement | null,
  fileNameBase: string,
  format: "svg" | "png",
  exportScale = 3
): Promise<void> {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute(
    "style",
    "background:#ffffff;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;"
  );

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);

  if (format === "svg") {
    const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileNameBase}.svg`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const width = Number(svgEl.getAttribute("data-export-width")) || 760;
  const height = Number(svgEl.getAttribute("data-export-height")) || 440;
  const scale = Math.max(1, Math.min(3, exportScale));

  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  await new Promise<void>((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(svgUrl);
        reject(new Error("Canvas context unavailable."));
        return;
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob((pngBlob) => {
        URL.revokeObjectURL(svgUrl);
        if (!pngBlob) {
          reject(new Error("Failed to encode PNG image."));
          return;
        }
        const pngUrl = URL.createObjectURL(pngBlob);
        const link = document.createElement("a");
        link.href = pngUrl;
        link.download = `${fileNameBase}.png`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
        resolve();
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      reject(new Error("Unable to rasterize SVG figure."));
    };
    img.src = svgUrl;
  });
}

export function D3FigureCanvas({
  figure,
  paletteId,
  customTitle,
  customXLabel,
  customYLabel,
  svgRef,
  onFix,
}: {
  figure: D3PreparedFigure;
  paletteId: D3PaletteId;
  customTitle?: string;
  customXLabel?: string;
  customYLabel?: string;
  svgRef: React.RefObject<SVGSVGElement | null>;
  onFix?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || figure.kind === "empty") return;

    const palette = D3_PALETTES[paletteId].colors;
    const width = 760;
    const height =
      figure.kind === "heatmap" || figure.kind === "forest"
        ? 460
        : figure.kind === "pie"
          ? 430
          : 440;

    svgEl.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svgEl.setAttribute("data-export-width", String(width));
    svgEl.setAttribute("data-export-height", String(height));

    const svg = d3.select(svgEl);
    svg.selectAll("*").remove();

    // Background rect ensures exported SVGs/PNGs stay readable in any viewer
    svg.append("rect").attr("width", width).attr("height", height).attr("fill", "#ffffff");

    const titleText = (customTitle?.trim() || figure.title || "Study Figure").slice(0, 90);
    svg
      .append("text")
      .attr("x", 24)
      .attr("y", 28)
      .attr("fill", "#0f172a")
      .attr("font-size", 15)
      .attr("font-weight", 700)
      .text(titleText);

    const showTip = (event: MouseEvent, title: string, lines: string[]) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box) return;
      setTooltip({
        x: event.clientX - box.left,
        y: event.clientY - box.top,
        title,
        lines,
      });
    };
    const hideTip = () => setTooltip(null);

    const axisTextStyle = (sel: d3.Selection<any, any, any, any>) => {
      sel.selectAll(".domain").attr("stroke", "#cbd5e1");
      sel.selectAll(".tick line").attr("stroke", "#e2e8f0");
      sel.selectAll(".tick text").attr("fill", "#475569").attr("font-size", 11);
    };

    const drawXLabel = (label: string, plotW: number, marginLeft: number, baselineY: number) => {
      svg
        .append("text")
        .attr("x", marginLeft + plotW / 2)
        .attr("y", baselineY)
        .attr("text-anchor", "middle")
        .attr("fill", "#334155")
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .text(label);
    };

    const drawYLabel = (label: string, plotH: number, marginTop: number, xPos = 18) => {
      svg
        .append("text")
        .attr("transform", `rotate(-90)`)
        .attr("x", -(marginTop + plotH / 2))
        .attr("y", xPos)
        .attr("text-anchor", "middle")
        .attr("fill", "#334155")
        .attr("font-size", 12)
        .attr("font-weight", 600)
        .text(label);
    };

    const drawLegend = (names: string[], xStart: number, yPos: number) => {
      let curX = xStart;
      const g = svg.append("g").attr("transform", `translate(0, ${yPos})`);
      names.slice(0, 7).forEach((name, idx) => {
        const label = truncateLabel(name, 18);
        const estWidth = label.length * 6.5 + 24;
        if (curX + estWidth > width - 24) return;
        const item = g.append("g").attr("transform", `translate(${curX}, 0)`);
        item
          .append("rect")
          .attr("width", 10)
          .attr("height", 10)
          .attr("rx", 2)
          .attr("y", -9)
          .attr("fill", palette[idx % palette.length]);
        item
          .append("text")
          .attr("x", 15)
          .attr("y", 0)
          .attr("fill", "#334155")
          .attr("font-size", 11)
          .text(label);
        curX += estWidth + 10;
      });
    };

    // ─── 1. HORIZONTAL BAR ───────────────────────────────────────────────────────
    if (figure.kind === "bar") {
      const longestLabel = Math.max(...figure.items.map((d) => truncateLabel(d.label, 24).length), 6);
      const margin = {
        top: 52,
        right: 36,
        bottom: 48,
        left: Math.min(200, Math.max(85, longestLabel * 6.8 + 18)),
      };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const maxVal = Math.max(...figure.items.map((d) => d.value), 0) * 1.12 || 1;
      const x = d3.scaleLinear().domain([0, maxVal]).nice().range([0, plotW]);
      const y = d3
        .scaleBand()
        .domain(figure.items.map((d) => d.label))
        .range([0, plotH])
        .padding(0.28);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisBottom(x).ticks(6).tickSize(plotH))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const yAxis = g
        .append("g")
        .call(d3.axisLeft(y).tickFormat((d) => truncateLabel(String(d), 24)));
      axisTextStyle(yAxis);

      const xAxis = g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(6));
      axisTextStyle(xAxis);

      g.selectAll("rect.bar")
        .data(figure.items)
        .enter()
        .append("rect")
        .attr("class", "bar")
        .attr("x", 0)
        .attr("y", (d) => y(d.label) ?? 0)
        .attr("width", (d) => Math.max(0, x(d.value)))
        .attr("height", y.bandwidth())
        .attr("rx", 3)
        .attr("fill", palette[0])
        .attr("fill-opacity", 0.9)
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, d.label, [
            figure.isMean ? `Mean: ${formatNum(d.value)} (n = ${d.count})` : `Count: ${d.count}`,
          ]);
        })
        .on("mouseleave", hideTip);

      g.selectAll("text.val")
        .data(figure.items)
        .enter()
        .append("text")
        .attr("x", (d) => x(d.value) + 6)
        .attr("y", (d) => (y(d.label) ?? 0) + y.bandwidth() / 2 + 4)
        .attr("fill", "#475569")
        .attr("font-size", 10.5)
        .text((d) => formatNum(d.value));

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 2. GROUPED BAR ──────────────────────────────────────────────────────────
    if (figure.kind === "grouped_bar") {
      const margin = { top: 68, right: 24, bottom: 64, left: 62 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      drawLegend(figure.seriesNames, margin.left, 50);

      const x0 = d3.scaleBand().domain(figure.categories).range([0, plotW]).padding(0.24);
      const x1 = d3.scaleBand().domain(figure.seriesNames).range([0, x0.bandwidth()]).padding(0.08);
      const maxVal =
        Math.max(
          ...figure.rows.flatMap((r) => figure.seriesNames.map((s) => r.values[s] ?? 0)),
          0
        ) * 1.12 || 1;
      const y = d3.scaleLinear().domain([0, maxVal]).nice().range([plotH, 0]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g
        .append("g")
        .attr("transform", `translate(0,${plotH})`)
        .call(d3.axisBottom(x0).tickFormat((d) => truncateLabel(String(d), 14)));
      axisTextStyle(gx);
      if (figure.categories.length > 4) {
        gx.selectAll("text").attr("transform", "rotate(-18)").style("text-anchor", "end");
      }

      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      const catGroups = g
        .selectAll("g.cat")
        .data(figure.rows)
        .enter()
        .append("g")
        .attr("class", "cat")
        .attr("transform", (d) => `translate(${x0(d.category) ?? 0},0)`);

      figure.seriesNames.forEach((series, sIdx) => {
        catGroups
          .append("rect")
          .attr("x", x1(series) ?? 0)
          .attr("y", (d) => y(d.values[series] ?? 0))
          .attr("width", x1.bandwidth())
          .attr("height", (d) => Math.max(0, plotH - y(d.values[series] ?? 0)))
          .attr("rx", 2)
          .attr("fill", palette[sIdx % palette.length])
          .style("cursor", "pointer")
          .on("mousemove", (event, d) => {
            showTip(event as unknown as MouseEvent, `${d.category} · ${series}`, [
              `Value: ${formatNum(d.values[series] ?? 0)}`,
            ]);
          })
          .on("mouseleave", hideTip);
      });

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 3. LINE / AREA ──────────────────────────────────────────────────────────
    if (figure.kind === "line" || figure.kind === "area") {
      const hasMulti = figure.series.length > 1;
      const margin = { top: hasMulti ? 68 : 52, right: 26, bottom: 56, left: 62 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      if (hasMulti) {
        drawLegend(
          figure.series.map((s) => s.name),
          margin.left,
          50
        );
      }

      const allPts = figure.series.flatMap((s) => s.points);
      const yExtent = d3.extent(allPts, (d) => d.y) as [number, number];
      const yMin = Math.min(0, yExtent[0] ?? 0);
      const yMax = (yExtent[1] ?? 1) * 1.1 || 1;
      const y = d3.scaleLinear().domain([yMin, yMax]).nice().range([plotH, 0]);

      let xNum: d3.ScaleLinear<number, number> | null = null;
      let xBand: d3.ScalePoint<string> | null = null;
      if (figure.xMode === "number") {
        const xExt = d3.extent(allPts, (d) => Number(d.x)) as [number, number];
        xNum = d3
          .scaleLinear()
          .domain(xExt[0] === xExt[1] ? [xExt[0] - 1, xExt[1] + 1] : xExt)
          .nice()
          .range([0, plotW]);
      } else {
        xBand = d3
          .scalePoint()
          .domain(figure.xCategories ?? [])
          .range([0, plotW])
          .padding(0.35);
      }

      const getX = (v: number | string) => (xNum ? xNum(Number(v)) : xBand?.(String(v)) ?? 0);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g
        .append("g")
        .attr("transform", `translate(0,${plotH})`)
        .call(
          xNum
            ? d3.axisBottom(xNum).ticks(6)
            : d3.axisBottom(xBand!).tickFormat((d) => truncateLabel(String(d), 14))
        );
      axisTextStyle(gx);

      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      figure.series.forEach((series, idx) => {
        const color = palette[idx % palette.length];
        if (figure.isArea && series.points.length >= 2) {
          const areaGen = d3
            .area<{ x: number | string; y: number }>()
            .x((d) => getX(d.x))
            .y0(y(Math.max(0, yMin)))
            .y1((d) => y(d.y));
          g.append("path")
            .datum(series.points)
            .attr("fill", color)
            .attr("fill-opacity", 0.16)
            .attr("d", areaGen);
        }

        const lineGen = d3
          .line<{ x: number | string; y: number }>()
          .x((d) => getX(d.x))
          .y((d) => y(d.y));

        g.append("path")
          .datum(series.points)
          .attr("fill", "none")
          .attr("stroke", color)
          .attr("stroke-width", 2.2)
          .attr("d", lineGen);

        g.selectAll(`circle.pt-${idx}`)
          .data(series.points)
          .enter()
          .append("circle")
          .attr("cx", (d) => getX(d.x))
          .attr("cy", (d) => y(d.y))
          .attr("r", 4)
          .attr("fill", color)
          .attr("stroke", "#ffffff")
          .attr("stroke-width", 1.5)
          .style("cursor", "pointer")
          .on("mousemove", (event, d) => {
            showTip(event as unknown as MouseEvent, series.name, [
              `${figure.xLabel}: ${d.x}`,
              `${figure.yLabel}: ${formatNum(d.y)}`,
            ]);
          })
          .on("mouseleave", hideTip);
      });

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 4. HISTOGRAM ────────────────────────────────────────────────────────────
    if (figure.kind === "hist") {
      const margin = { top: 52, right: 26, bottom: 52, left: 60 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const xMin = figure.bins[0]?.x0 ?? 0;
      const xMax = figure.bins[figure.bins.length - 1]?.x1 ?? 1;
      const maxCount = Math.max(...figure.bins.map((b) => b.count), 1);

      const x = d3.scaleLinear().domain([xMin, xMax]).range([0, plotW]);
      const y = d3.scaleLinear().domain([0, maxCount * 1.15]).nice().range([plotH, 0]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(7));
      axisTextStyle(gx);
      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      g.selectAll("rect.hist")
        .data(figure.bins)
        .enter()
        .append("rect")
        .attr("x", (d) => x(d.x0) + 1)
        .attr("y", (d) => y(d.count))
        .attr("width", (d) => Math.max(2, x(d.x1) - x(d.x0) - 2))
        .attr("height", (d) => Math.max(0, plotH - y(d.count)))
        .attr("rx", 2)
        .attr("fill", palette[0])
        .attr("fill-opacity", 0.88)
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, `[${formatNum(d.x0)}, ${formatNum(d.x1)})`, [
            `Participants: ${d.count}`,
          ]);
        })
        .on("mouseleave", hideTip);

      if (figure.mean !== null) {
        const mx = x(figure.mean);
        g.append("line")
          .attr("x1", mx)
          .attr("x2", mx)
          .attr("y1", 0)
          .attr("y2", plotH)
          .attr("stroke", "#0f172a")
          .attr("stroke-width", 1.5)
          .attr("stroke-dasharray", "5,4");
        g.append("text")
          .attr("x", Math.min(plotW - 85, mx + 6))
          .attr("y", 14)
          .attr("fill", "#0f172a")
          .attr("font-size", 11)
          .attr("font-weight", 600)
          .text(`Mean: ${formatNum(figure.mean)} (n=${figure.total})`);
      }

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 5. BOX PLOT & VIOLIN PLOT ───────────────────────────────────────────────
    if (figure.kind === "box" || figure.kind === "violin") {
      const margin = { top: 52, right: 24, bottom: 60, left: 62 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const x = d3
        .scaleBand()
        .domain(figure.items.map((d) => d.label))
        .range([0, plotW])
        .padding(0.28);

      const allVals =
        figure.kind === "box"
          ? figure.items.flatMap((d) => [d.min, d.max, ...d.outliers])
          : figure.items.flatMap((d) => d.density.map((pt) => pt.value));
      const [minY, maxY] = d3.extent(allVals) as [number, number];
      const pad = (maxY - minY) * 0.08 || 1;
      const y = d3.scaleLinear().domain([minY - pad, maxY + pad]).nice().range([plotH, 0]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g
        .append("g")
        .attr("transform", `translate(0,${plotH})`)
        .call(d3.axisBottom(x).tickFormat((d) => truncateLabel(String(d), 15)));
      axisTextStyle(gx);
      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      if (figure.kind === "box") {
        figure.items.forEach((d, idx) => {
          const cx = (x(d.label) ?? 0) + x.bandwidth() / 2;
          const bw = Math.min(48, x.bandwidth() * 0.72);
          const color = palette[idx % palette.length];

          // Whisker stem
          g.append("line")
            .attr("x1", cx)
            .attr("x2", cx)
            .attr("y1", y(d.min))
            .attr("y2", y(d.max))
            .attr("stroke", "#334155")
            .attr("stroke-width", 1.3);

          // Whisker caps
          [d.min, d.max].forEach((capVal) => {
            g.append("line")
              .attr("x1", cx - bw * 0.25)
              .attr("x2", cx + bw * 0.25)
              .attr("y1", y(capVal))
              .attr("y2", y(capVal))
              .attr("stroke", "#334155")
              .attr("stroke-width", 1.3);
          });

          // IQR Box
          g.append("rect")
            .attr("x", cx - bw / 2)
            .attr("y", y(d.q3))
            .attr("width", bw)
            .attr("height", Math.max(2, y(d.q1) - y(d.q3)))
            .attr("rx", 3)
            .attr("fill", color)
            .attr("fill-opacity", 0.75)
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 1.2)
            .style("cursor", "pointer")
            .on("mousemove", (event) => {
              showTip(event as unknown as MouseEvent, `${d.label} (n = ${d.n})`, [
                `Median: ${formatNum(d.median)}`,
                `IQR: ${formatNum(d.q1)} – ${formatNum(d.q3)}`,
                `Range: ${formatNum(d.min)} – ${formatNum(d.max)}`,
              ]);
            })
            .on("mouseleave", hideTip);

          // Median line
          g.append("line")
            .attr("x1", cx - bw / 2)
            .attr("x2", cx + bw / 2)
            .attr("y1", y(d.median))
            .attr("y2", y(d.median))
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 2.2);

          // Outliers
          d.outliers.forEach((ov) => {
            g.append("circle")
              .attr("cx", cx)
              .attr("cy", y(ov))
              .attr("r", 3)
              .attr("fill", "none")
              .attr("stroke", color)
              .attr("stroke-width", 1.5);
          });
        });
      } else {
        figure.items.forEach((d, idx) => {
          const cx = (x(d.label) ?? 0) + x.bandwidth() / 2;
          const halfMax = Math.min(44, x.bandwidth() * 0.45);
          const color = palette[idx % palette.length];

          const areaGen = d3
            .area<{ value: number; density: number }>()
            .x0((pt) => cx - pt.density * halfMax)
            .x1((pt) => cx + pt.density * halfMax)
            .y((pt) => y(pt.value))
            .curve(d3.curveCatmullRom);

          g.append("path")
            .datum(d.density)
            .attr("fill", color)
            .attr("fill-opacity", 0.32)
            .attr("stroke", color)
            .attr("stroke-width", 1.5)
            .attr("d", areaGen)
            .style("cursor", "pointer")
            .on("mousemove", (event) => {
              showTip(event as unknown as MouseEvent, `${d.label} (n = ${d.n})`, [
                `Median: ${formatNum(d.median)} (Mean: ${formatNum(d.mean)})`,
                `IQR: ${formatNum(d.q1)} – ${formatNum(d.q3)}`,
              ]);
            })
            .on("mouseleave", hideTip);

          // Inner IQR bar & median point
          g.append("line")
            .attr("x1", cx)
            .attr("x2", cx)
            .attr("y1", y(d.q1))
            .attr("y2", y(d.q3))
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 4)
            .attr("stroke-linecap", "round");

          g.append("circle")
            .attr("cx", cx)
            .attr("cy", y(d.median))
            .attr("r", 3.5)
            .attr("fill", "#ffffff")
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 1.6);
        });
      }

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 6. MEAN +/- 95% CI ERROR BAR ────────────────────────────────────────────
    if (figure.kind === "ci_errorbar") {
      const margin = { top: 52, right: 28, bottom: 60, left: 66 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const x = d3
        .scaleBand()
        .domain(figure.items.map((d) => d.label))
        .range([0, plotW])
        .padding(0.3);
      const minY = Math.min(...figure.items.map((d) => d.ciLow));
      const maxY = Math.max(...figure.items.map((d) => d.ciHigh));
      const pad = (maxY - minY) * 0.14 || 1;
      const y = d3.scaleLinear().domain([minY - pad, maxY + pad]).nice().range([plotH, 0]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g
        .append("g")
        .attr("transform", `translate(0,${plotH})`)
        .call(d3.axisBottom(x).tickFormat((d) => truncateLabel(String(d), 15)));
      axisTextStyle(gx);
      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      if (figure.overallMean !== null) {
        const my = y(figure.overallMean);
        g.append("line")
          .attr("x1", 0)
          .attr("x2", plotW)
          .attr("y1", my)
          .attr("y2", my)
          .attr("stroke", "#94a3b8")
          .attr("stroke-dasharray", "4,4");
      }

      figure.items.forEach((d, idx) => {
        const cx = (x(d.label) ?? 0) + x.bandwidth() / 2;
        const color = palette[idx % palette.length];

        g.append("line")
          .attr("x1", cx)
          .attr("x2", cx)
          .attr("y1", y(d.ciLow))
          .attr("y2", y(d.ciHigh))
          .attr("stroke", "#0f172a")
          .attr("stroke-width", 2);

        [d.ciLow, d.ciHigh].forEach((capVal) => {
          g.append("line")
            .attr("x1", cx - 8)
            .attr("x2", cx + 8)
            .attr("y1", y(capVal))
            .attr("y2", y(capVal))
            .attr("stroke", "#0f172a")
            .attr("stroke-width", 1.8);
        });

        g.append("circle")
          .attr("cx", cx)
          .attr("cy", y(d.mean))
          .attr("r", 6.5)
          .attr("fill", color)
          .attr("stroke", "#ffffff")
          .attr("stroke-width", 1.8)
          .style("cursor", "pointer")
          .on("mousemove", (event) => {
            showTip(event as unknown as MouseEvent, `${d.label} (n = ${d.n})`, [
              `Mean: ${formatNum(d.mean)} ± ${formatNum(d.sd)} SD`,
              `95% CI: [${formatNum(d.ciLow)}, ${formatNum(d.ciHigh)}]`,
            ]);
          })
          .on("mouseleave", hideTip);
      });

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 7. FOREST PLOT ──────────────────────────────────────────────────────────
    if (figure.kind === "forest") {
      const longestLabel = Math.max(...figure.items.map((d) => truncateLabel(d.label, 22).length), 8);
      const margin = {
        top: 56,
        right: 170,
        bottom: 50,
        left: Math.min(185, Math.max(95, longestLabel * 6.5 + 16)),
      };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const xMin = Math.min(...figure.items.map((d) => d.ciLow), figure.referenceValue);
      const xMax = Math.max(...figure.items.map((d) => d.ciHigh), figure.referenceValue);
      const pad = (xMax - xMin) * 0.12 || 1;
      const x = d3.scaleLinear().domain([xMin - pad, xMax + pad]).nice().range([0, plotW]);
      const y = d3
        .scaleBand()
        .domain(figure.items.map((d) => d.label))
        .range([0, plotH])
        .padding(0.32);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      // Alternating subtle bands
      figure.items.forEach((d, idx) => {
        if (idx % 2 === 0) {
          g.append("rect")
            .attr("x", 0)
            .attr("y", y(d.label) ?? 0)
            .attr("width", plotW + 150)
            .attr("height", y.bandwidth())
            .attr("fill", "#f8fafc");
        }
      });

      const gy = g.append("g").call(d3.axisLeft(y).tickFormat((d) => truncateLabel(String(d), 22)));
      axisTextStyle(gy);
      const gx = g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(6));
      axisTextStyle(gx);

      // Reference line
      const refX = x(figure.referenceValue);
      g.append("line")
        .attr("x1", refX)
        .attr("x2", refX)
        .attr("y1", 0)
        .attr("y2", plotH)
        .attr("stroke", "#64748b")
        .attr("stroke-dasharray", "4,4")
        .attr("stroke-width", 1.3);

      // Header for right-hand table
      g.append("text")
        .attr("x", plotW + 12)
        .attr("y", -10)
        .attr("fill", "#475569")
        .attr("font-size", 10.5)
        .attr("font-weight", 700)
        .text("Estimate [95% CI]");

      figure.items.forEach((d) => {
        const cy = (y(d.label) ?? 0) + y.bandwidth() / 2;

        g.append("line")
          .attr("x1", x(d.ciLow))
          .attr("x2", x(d.ciHigh))
          .attr("y1", cy)
          .attr("y2", cy)
          .attr("stroke", "#0f172a")
          .attr("stroke-width", 1.8);

        g.append("rect")
          .attr("x", x(d.estimate) - 5)
          .attr("y", cy - 5)
          .attr("width", 10)
          .attr("height", 10)
          .attr("fill", palette[0])
          .style("cursor", "pointer")
          .on("mousemove", (event) => {
            showTip(event as unknown as MouseEvent, d.label, [
              `Estimate: ${formatNum(d.estimate)}`,
              `95% CI: [${formatNum(d.ciLow)}, ${formatNum(d.ciHigh)}]`,
              `n = ${d.n}`,
            ]);
          })
          .on("mouseleave", hideTip);

        g.append("text")
          .attr("x", plotW + 12)
          .attr("y", cy + 3.5)
          .attr("fill", "#0f172a")
          .attr("font-size", 10.5)
          .attr("font-family", "monospace")
          .text(`${formatNum(d.estimate)} [${formatNum(d.ciLow)}, ${formatNum(d.ciHigh)}]`);
      });

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      return;
    }

    // ─── 8. SCATTER + REGRESSION TRENDLINE ───────────────────────────────────────
    if (figure.kind === "scatter") {
      const hasGroups = figure.groups.length > 1;
      const margin = { top: hasGroups ? 68 : 52, right: 28, bottom: 54, left: 62 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      if (hasGroups) {
        drawLegend(figure.groups, margin.left, 50);
      }

      const [xMin, xMax] = d3.extent(figure.points, (p) => p.x) as [number, number];
      const [yMin, yMax] = d3.extent(figure.points, (p) => p.y) as [number, number];
      const xPad = (xMax - xMin) * 0.08 || 1;
      const yPad = (yMax - yMin) * 0.1 || 1;

      const x = d3.scaleLinear().domain([xMin - xPad, xMax + xPad]).nice().range([0, plotW]);
      const y = d3.scaleLinear().domain([yMin - yPad, yMax + yPad]).nice().range([plotH, 0]);
      const colorFor = (grp: string) => {
        const idx = Math.max(0, figure.groups.indexOf(grp));
        return palette[idx % palette.length];
      };

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      g.append("g")
        .call(d3.axisLeft(y).ticks(5).tickSize(-plotW))
        .call((s) => s.select(".domain").remove())
        .call((s) => s.selectAll("line").attr("stroke", "#f1f5f9"))
        .call((s) => s.selectAll("text").remove());

      const gx = g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(6));
      axisTextStyle(gx);
      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      if (figure.trendLine) {
        const { slope, intercept, r, r2, xMin: tMin, xMax: tMax } = figure.trendLine;
        g.append("line")
          .attr("x1", x(tMin))
          .attr("y1", y(slope * tMin + intercept))
          .attr("x2", x(tMax))
          .attr("y2", y(slope * tMax + intercept))
          .attr("stroke", "#0f172a")
          .attr("stroke-width", 1.5)
          .attr("stroke-dasharray", "5,4");

        g.append("text")
          .attr("x", plotW - 6)
          .attr("y", 14)
          .attr("text-anchor", "end")
          .attr("fill", "#334155")
          .attr("font-size", 11)
          .attr("font-weight", 600)
          .text(`r = ${r.toFixed(2)}, R² = ${r2.toFixed(2)}`);
      }

      g.selectAll("circle.dot")
        .data(figure.points)
        .enter()
        .append("circle")
        .attr("cx", (d) => x(d.x))
        .attr("cy", (d) => y(d.y))
        .attr("r", 4.8)
        .attr("fill", (d) => colorFor(d.group))
        .attr("fill-opacity", 0.85)
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 1)
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, d.group, [
            `${figure.xLabel}: ${formatNum(d.x)}`,
            `${figure.yLabel}: ${formatNum(d.y)}`,
          ]);
        })
        .on("mouseleave", hideTip);

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 9. BLAND-ALTMAN AGREEMENT PLOT ──────────────────────────────────────────
    if (figure.kind === "bland_altman") {
      const margin = { top: 56, right: 110, bottom: 54, left: 66 };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const [xMin, xMax] = d3.extent(figure.points, (p) => p.mean) as [number, number];
      const yMinRaw = Math.min(...figure.points.map((p) => p.diff), figure.lowerLoA);
      const yMaxRaw = Math.max(...figure.points.map((p) => p.diff), figure.upperLoA);
      const xPad = (xMax - xMin) * 0.08 || 1;
      const yPad = (yMaxRaw - yMinRaw) * 0.14 || 1;

      const x = d3.scaleLinear().domain([xMin - xPad, xMax + xPad]).nice().range([0, plotW]);
      const y = d3.scaleLinear().domain([yMinRaw - yPad, yMaxRaw + yPad]).nice().range([plotH, 0]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      const gx = g.append("g").attr("transform", `translate(0,${plotH})`).call(d3.axisBottom(x).ticks(6));
      axisTextStyle(gx);
      const gy = g.append("g").call(d3.axisLeft(y).ticks(5));
      axisTextStyle(gy);

      const refLines = [
        { val: figure.upperLoA, label: `+1.96 SD (${formatNum(figure.upperLoA)})`, color: "#d97706", dash: "5,4" },
        { val: figure.bias, label: `Bias (${formatNum(figure.bias)})`, color: "#0f172a", dash: "" },
        { val: figure.lowerLoA, label: `-1.96 SD (${formatNum(figure.lowerLoA)})`, color: "#d97706", dash: "5,4" },
      ];
      refLines.forEach((rl) => {
        const ly = y(rl.val);
        g.append("line")
          .attr("x1", 0)
          .attr("x2", plotW)
          .attr("y1", ly)
          .attr("y2", ly)
          .attr("stroke", rl.color)
          .attr("stroke-width", 1.4)
          .attr("stroke-dasharray", rl.dash || null);
        g.append("text")
          .attr("x", plotW + 6)
          .attr("y", ly + 3)
          .attr("fill", rl.color)
          .attr("font-size", 10)
          .attr("font-weight", 600)
          .text(rl.label);
      });

      g.selectAll("circle.ba")
        .data(figure.points)
        .enter()
        .append("circle")
        .attr("cx", (d) => x(d.mean))
        .attr("cy", (d) => y(d.diff))
        .attr("r", 4.5)
        .attr("fill", palette[0])
        .attr("fill-opacity", 0.85)
        .attr("stroke", "#ffffff")
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, `Observation #${d.index}`, [
            `Mean: ${formatNum(d.mean)}`,
            `Difference: ${formatNum(d.diff)}`,
          ]);
        })
        .on("mouseleave", hideTip);

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
      return;
    }

    // ─── 10. DONUT / PIE ─────────────────────────────────────────────────────────
    if (figure.kind === "pie") {
      const cx = width * 0.37;
      const cy = height * 0.54;
      const outerR = Math.min(width, height) * 0.32;
      const innerR = outerR * 0.55;

      const g = svg.append("g").attr("transform", `translate(${cx},${cy})`);
      const pieGen = d3.pie<{ label: string; count: number; pct: number }>().value((d) => d.count).sort(null);
      const arcGen = d3
        .arc<d3.PieArcDatum<{ label: string; count: number; pct: number }>>()
        .innerRadius(innerR)
        .outerRadius(outerR);

      g.selectAll("path")
        .data(pieGen(figure.slices))
        .enter()
        .append("path")
        .attr("d", arcGen)
        .attr("fill", (_, idx) => palette[idx % palette.length])
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 2)
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, d.data.label, [
            `${d.data.count} (${d.data.pct.toFixed(1)}%)`,
          ]);
        })
        .on("mouseleave", hideTip);

      g.append("text")
        .attr("text-anchor", "middle")
        .attr("y", -4)
        .attr("fill", "#0f172a")
        .attr("font-size", 18)
        .attr("font-weight", 700)
        .text(String(figure.total));
      g.append("text")
        .attr("text-anchor", "middle")
        .attr("y", 14)
        .attr("fill", "#64748b")
        .attr("font-size", 11)
        .text("Total");

      // Clean right-hand legend
      const legend = svg.append("g").attr("transform", `translate(${width * 0.64}, 100)`);
      figure.slices.forEach((s, idx) => {
        const row = legend.append("g").attr("transform", `translate(0, ${idx * 34})`);
        row
          .append("rect")
          .attr("width", 11)
          .attr("height", 11)
          .attr("rx", 2.5)
          .attr("y", -9)
          .attr("fill", palette[idx % palette.length]);
        row
          .append("text")
          .attr("x", 18)
          .attr("y", 0)
          .attr("fill", "#0f172a")
          .attr("font-size", 12)
          .attr("font-weight", 600)
          .text(truncateLabel(s.label, 22));
        row
          .append("text")
          .attr("x", 18)
          .attr("y", 14)
          .attr("fill", "#64748b")
          .attr("font-size", 10.5)
          .text(`${s.count} (${s.pct.toFixed(1)}%)`);
      });
      return;
    }

    // ─── 11. HEATMAP ─────────────────────────────────────────────────────────────
    if (figure.kind === "heatmap") {
      const longestY = Math.max(...figure.yLabels.map((l) => truncateLabel(l, 18).length), 6);
      const margin = {
        top: 56,
        right: 30,
        bottom: 92,
        left: Math.min(170, Math.max(82, longestY * 6.4 + 16)),
      };
      const plotW = width - margin.left - margin.right;
      const plotH = height - margin.top - margin.bottom;

      const x = d3.scaleBand().domain(figure.xLabels).range([0, plotW]).padding(0.05);
      const y = d3.scaleBand().domain(figure.yLabels).range([0, plotH]).padding(0.05);

      const colorScale = figure.isCorrelation
        ? d3.scaleLinear<string>().domain([-1, 0, 1]).range(["#dc2626", "#f8fafc", "#059669"])
        : d3.scaleSequential(d3.interpolateYlGn).domain([0, figure.zMax || 1]);

      const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

      const gx = g
        .append("g")
        .attr("transform", `translate(0,${plotH})`)
        .call(d3.axisBottom(x).tickFormat((d) => truncateLabel(String(d), 15)));
      axisTextStyle(gx);
      gx.selectAll("text").attr("transform", "rotate(-22)").style("text-anchor", "end");

      const gy = g
        .append("g")
        .call(d3.axisLeft(y).tickFormat((d) => truncateLabel(String(d), 18)));
      axisTextStyle(gy);

      g.selectAll("rect.cell")
        .data(figure.cells)
        .enter()
        .append("rect")
        .attr("x", (d) => x(d.x) ?? 0)
        .attr("y", (d) => y(d.y) ?? 0)
        .attr("width", x.bandwidth())
        .attr("height", y.bandwidth())
        .attr("rx", 3)
        .attr("fill", (d) => colorScale(d.value))
        .attr("stroke", "#e2e8f0")
        .style("cursor", "pointer")
        .on("mousemove", (event, d) => {
          showTip(event as unknown as MouseEvent, `${d.y} × ${d.x}`, [
            figure.isCorrelation ? `Correlation r = ${d.formatted}` : `Count: ${d.formatted}`,
          ]);
        })
        .on("mouseleave", hideTip);

      g.selectAll("text.cell-val")
        .data(figure.cells)
        .enter()
        .append("text")
        .attr("x", (d) => (x(d.x) ?? 0) + x.bandwidth() / 2)
        .attr("y", (d) => (y(d.y) ?? 0) + y.bandwidth() / 2 + 4)
        .attr("text-anchor", "middle")
        .attr("font-size", 11)
        .attr("font-weight", 600)
        .attr("fill", (d) => {
          if (figure.isCorrelation) return Math.abs(d.value) >= 0.6 ? "#ffffff" : "#0f172a";
          return d.value / (figure.zMax || 1) >= 0.62 ? "#ffffff" : "#0f172a";
        })
        .style("pointer-events", "none")
        .text((d) => d.formatted);

      drawXLabel(customXLabel || figure.xLabel, plotW, margin.left, height - 10);
      drawYLabel(customYLabel || figure.yLabel, plotH, margin.top, 16);
    }
  }, [figure, paletteId, customTitle, customXLabel, customYLabel, svgRef]);

  if (figure.kind === "empty") {
    return (
      <div className="flex flex-1 min-h-[280px] flex-col items-center justify-center gap-2 rounded-sm border border-dashed border-amber-500/40 bg-amber-500/5 px-5 text-center">
        <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
        <p className="text-sm font-medium text-foreground">Unable to render this figure</p>
        <p className="max-w-xs text-xs text-muted-foreground">{figure.reason}</p>
        {onFix && (
          <button
            type="button"
            onClick={onFix}
            className="mt-1 rounded-sm border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            Review chart controls
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative flex flex-1 min-h-0 items-center justify-center overflow-hidden rounded-sm border border-border/60 bg-white p-2 sm:p-3"
    >
      <svg
        ref={svgRef}
        role="img"
        aria-label={`Interactive ${figure.kind} chart`}
        preserveAspectRatio="xMidYMid meet"
        className="mx-auto block h-full max-h-full w-full max-w-full select-none"
      />
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 rounded-md border border-slate-200 bg-slate-900/95 px-2.5 py-1.5 text-[11px] text-white shadow-md"
          style={{
            left: Math.min(tooltip.x + 12, 480),
            top: Math.max(8, tooltip.y - 42),
          }}
        >
          <p className="font-semibold">{tooltip.title}</p>
          {tooltip.lines.map((line, i) => (
            <p key={i} className="text-slate-200">
              {line}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
