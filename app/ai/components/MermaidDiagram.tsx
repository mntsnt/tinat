"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Code2, Copy, Download, Eye, GitFork } from "lucide-react";
import {
  parseMermaidFlowchart,
  renderMermaidFlowchartSvg,
} from "@/lib/ai/mermaidSvg";

interface MermaidDiagramProps {
  code: string;
}

function safeSlug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 32) || "tinat-diagram"
  );
}

function detectDarkMode(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

export function MermaidDiagram({ code }: MermaidDiagramProps) {
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(detectDarkMode());
    const observer = new MutationObserver(() => {
      setIsDark(detectDarkMode());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  const parsed = useMemo(() => parseMermaidFlowchart(code), [code]);
  const svg = useMemo(
    () => (parsed ? renderMermaidFlowchartSvg(parsed, isDark) : ""),
    [parsed, isDark]
  );

  function handleDownloadSvg() {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${safeSlug(parsed?.nodes[0]?.label || "tinat-diagram")}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function handleDownloadPng() {
    if (!svg) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(svg, "image/svg+xml");
    const svgEl = doc.documentElement;
    const width = Number.parseFloat(svgEl.getAttribute("width") || "") || 960;
    const height = Number.parseFloat(svgEl.getAttribute("height") || "") || 540;

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    img.onload = () => {
      ctx.fillStyle = isDark ? "#141416" : "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(svgUrl);

      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${safeSlug(parsed?.nodes[0]?.label || "tinat-diagram")}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
    };
    img.src = svgUrl;
  }

  function handleCopyCode() {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section
      aria-label="Visual diagram"
      className="not-prose my-4 overflow-hidden rounded-lg border border-border bg-card shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-3 py-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <GitFork className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          Diagram
        </span>
        <div className="flex items-center gap-1">
          {svg && (
            <>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex h-6 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Download className="h-3 w-3" />
                SVG
              </button>
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex h-6 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Download className="h-3 w-3" />
                PNG
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex h-6 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Copy Mermaid source"
          >
            {copied ? (
              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
          </button>
          {svg && (
            <button
              type="button"
              onClick={() => setShowCode((prev) => !prev)}
              className="inline-flex h-6 items-center gap-1 rounded-sm border border-border bg-background px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {showCode ? <Eye className="h-3 w-3" /> : <Code2 className="h-3 w-3" />}
              {showCode ? "View" : "Code"}
            </button>
          )}
        </div>
      </header>

      {showCode || !svg ? (
        <pre className="overflow-x-auto bg-muted/40 p-3 text-xs leading-relaxed text-foreground">
          <code>{code}</code>
        </pre>
      ) : (
        <div
          className="flex justify-center overflow-x-auto bg-card p-4 [&_svg]:h-auto [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      )}
    </section>
  );
}
