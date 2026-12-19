"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  X,
  Download,
  Share2,
  Check,
  Smartphone,
  Square,
  RectangleVertical,
  RectangleHorizontal,
  Copy,
} from "lucide-react";

export type DeckTheme = "day" | "night" | "emerald";
export type DeckFormat = "story" | "square" | "portrait" | "landscape";

interface QuestionDeckModalProps {
  isOpen: boolean;
  onClose: () => void;
  question: {
    id: string;
    questionText: string;
    answerText?: string | null;
    createdAt?: string | Date;
  };
  recipient: {
    displayName: string;
    username: string;
    avatarUrl?: string | null;
  };
}

interface PaletteSpec {
  id: DeckTheme;
  label: string;
  bgTop: string;
  bgBottom: string;
  patternDot: string;
  patternT: string;
  cardBg: string;
  cardBorder: string;
  eyebrowColor: string;
  questionColor: string;
  answerColor: string;
  mutedColor: string;
  accentColor: string;
  swatchClass: string;
}

const PALETTES: Record<DeckTheme, PaletteSpec> = {
  day: {
    id: "day",
    label: "Light",
    bgTop: "#f9fbf9",
    bgBottom: "#eef5f0",
    patternDot: "rgba(5, 150, 105, 0.055)",
    patternT: "rgba(5, 150, 105, 0.11)",
    cardBg: "rgba(255, 255, 255, 0.88)",
    cardBorder: "rgba(5, 150, 105, 0.16)",
    eyebrowColor: "#047857",
    questionColor: "#0f172a",
    answerColor: "#334155",
    mutedColor: "#64748b",
    accentColor: "#059669",
    swatchClass: "bg-[#f4f8f5] border-emerald-600/30",
  },
  emerald: {
    id: "emerald",
    label: "Tinat Green",
    bgTop: "#062c22",
    bgBottom: "#031b15",
    patternDot: "rgba(110, 231, 183, 0.06)",
    patternT: "rgba(52, 211, 153, 0.14)",
    cardBg: "rgba(6, 56, 43, 0.72)",
    cardBorder: "rgba(52, 211, 153, 0.22)",
    eyebrowColor: "#6ee7b7",
    questionColor: "#ffffff",
    answerColor: "#d1fae5",
    mutedColor: "#a7f3d0",
    accentColor: "#10b981",
    swatchClass: "bg-[#062c22] border-emerald-400/40",
  },
  night: {
    id: "night",
    label: "Dark",
    bgTop: "#0f1419",
    bgBottom: "#090d11",
    patternDot: "rgba(255, 255, 255, 0.04)",
    patternT: "rgba(16, 185, 129, 0.12)",
    cardBg: "rgba(22, 29, 36, 0.86)",
    cardBorder: "rgba(255, 255, 255, 0.10)",
    eyebrowColor: "#34d399",
    questionColor: "#f8fafc",
    answerColor: "#cbd5e1",
    mutedColor: "#94a3b8",
    accentColor: "#10b981",
    swatchClass: "bg-[#0f1419] border-slate-600",
  },
};

function drawTinatMatrixMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  activeColor: string,
  dimColor: string
) {
  const step = size / 3;
  const r = size * 0.115;
  // 3x3 Tinat T-grid: top row (0,0),(1,0),(2,0) + center column (1,1),(1,2) active
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const isT = row === 0 || col === 1;
      ctx.beginPath();
      ctx.arc(x + col * step + step / 2, y + row * step + step / 2, r, 0, Math.PI * 2);
      ctx.fillStyle = isT ? activeColor : dimColor;
      ctx.fill();
    }
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.save();
  ctx.font = font;
  const paragraphs = text.split(/\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  ctx.restore();
  return lines;
}

export function QuestionDeckModal({
  isOpen,
  onClose,
  question,
  recipient,
}: QuestionDeckModalProps) {
  const [format, setFormat] = useState<DeckFormat>("story");
  const [theme, setTheme] = useState<DeckTheme>("day");
  const [downloading, setDownloading] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => setFontsReady(true)).catch(() => setFontsReady(true));
    } else {
      setFontsReady(true);
    }
  }, []);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dims: Record<DeckFormat, { w: number; h: number; padX: number; padY: number }> = {
      story: { w: 1080, h: 1920, padX: 88, padY: 120 },
      portrait: { w: 1080, h: 1350, padX: 84, padY: 88 },
      square: { w: 1080, h: 1080, padX: 80, padY: 78 },
      landscape: { w: 1200, h: 675, padX: 72, padY: 48 },
    };

    const cfg = dims[format];
    const scale = 2; // Always crisp 2x export
    canvas.width = cfg.w * scale;
    canvas.height = cfg.h * scale;
    canvas.dataset.fontsReady = fontsReady ? "true" : "false";

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const palette = PALETTES[theme];
    const { w, h, padX, padY } = cfg;

    // 1. Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.4, h);
    bgGrad.addColorStop(0, palette.bgTop);
    bgGrad.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Subtle Tinat 3x3 T-matrix brand background pattern
    ctx.save();
    const tile = format === "landscape" ? 132 : 156;
    const markSize = format === "landscape" ? 32 : 38;
    for (let y = -tile / 2, rowIdx = 0; y < h + tile; y += tile, rowIdx++) {
      const xOffset = (rowIdx % 2) * (tile / 2);
      for (let x = -tile / 2 + xOffset; x < w + tile; x += tile) {
        drawTinatMatrixMark(ctx, x, y, markSize, palette.patternT, palette.patternDot);
      }
    }
    ctx.restore();

    // 3. Top Editorial Header: Tinat Logo + TINAT ASK | @handle
    const headerY = padY;
    const headerMarkSize = format === "landscape" ? 30 : 36;
    drawTinatMatrixMark(
      ctx,
      padX,
      headerY,
      headerMarkSize,
      palette.accentColor,
      palette.patternT
    );

    ctx.save();
    ctx.fillStyle = palette.eyebrowColor;
    ctx.font = `700 ${format === "landscape" ? 20 : 22}px 'Outfit', system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("TINAT ASK", padX + headerMarkSize + 18, headerY + headerMarkSize / 2);

    ctx.fillStyle = palette.mutedColor;
    ctx.font = `500 ${format === "landscape" ? 20 : 22}px 'Figtree', system-ui, sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(`@${recipient.username}`, w - padX, headerY + headerMarkSize / 2);
    ctx.restore();

    // 4. Adaptive Sizing for Question & Answer inside centered card
    const footerHeight = format === "landscape" ? 44 : 56;
    const headerBottom = headerY + headerMarkSize + (format === "landscape" ? 28 : 48);
    const footerTop = h - padY - footerHeight;
    const availableHeight = footerTop - headerBottom;

    const cardWidth = w - padX * 2;
    const cardPadX = format === "landscape" ? 48 : 56;
    const cardPadY = format === "landscape" ? 38 : 54;
    const innerWidth = cardWidth - cardPadX * 2;

    const answerText = (question.answerText || "").trim();
    const baseQSize =
      format === "landscape" ? 34 : format === "square" ? 42 : format === "portrait" ? 44 : 48;
    const baseASize =
      format === "landscape" ? 25 : format === "square" ? 31 : format === "portrait" ? 33 : 36;

    let qSize = baseQSize;
    let aSize = baseASize;
    let qLines: string[] = [];
    let aLines: string[] = [];
    let qLineHeight = 0;
    let aLineHeight = 0;
    let dividerGap = format === "landscape" ? 24 : 36;
    let totalCardHeight = 0;

    // Auto-scale typography gracefully until content fits cleanly
    for (let attempt = 0; attempt < 8; attempt++) {
      const qFont = `700 ${qSize}px 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif`;
      const aFont = `500 ${aSize}px 'Figtree', -apple-system, BlinkMacSystemFont, sans-serif`;
      qLineHeight = Math.round(qSize * 1.28);
      aLineHeight = Math.round(aSize * 1.42);
      qLines = wrapTextLines(ctx, question.questionText, innerWidth, qFont);
      aLines = answerText ? wrapTextLines(ctx, answerText, innerWidth, aFont) : [];

      const qBlock = qLines.length * qLineHeight;
      const aBlock = aLines.length > 0 ? dividerGap * 2 + 4 + aLines.length * aLineHeight : 0;
      totalCardHeight = cardPadY * 2 + qBlock + aBlock;

      if (totalCardHeight <= availableHeight * 0.94 || qSize <= 22) {
        break;
      }
      qSize = Math.round(qSize * 0.88);
      aSize = Math.round(aSize * 0.88);
      dividerGap = Math.max(16, Math.round(dividerGap * 0.9));
    }

    // Center the editorial card vertically in the safe space
    const cardY = headerBottom + Math.max(0, (availableHeight - totalCardHeight) / 2);

    ctx.save();
    drawRoundedRect(ctx, padX, cardY, cardWidth, totalCardHeight, format === "landscape" ? 14 : 18);
    ctx.fillStyle = palette.cardBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.cardBorder;
    ctx.stroke();
    ctx.restore();

    // Draw Question
    let cursorY = cardY + cardPadY;
    ctx.save();
    ctx.font = `700 ${qSize}px 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillStyle = palette.questionColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const line of qLines) {
      ctx.fillText(line, padX + cardPadX, cursorY);
      cursorY += qLineHeight;
    }
    ctx.restore();

    // Draw Accent Rule + Answer
    if (aLines.length > 0) {
      cursorY += dividerGap;
      ctx.save();
      ctx.fillStyle = palette.accentColor;
      drawRoundedRect(ctx, padX + cardPadX, cursorY, 56, 4, 2);
      ctx.fill();
      ctx.restore();

      cursorY += 4 + dividerGap;
      ctx.save();
      ctx.font = `500 ${aSize}px 'Figtree', -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.fillStyle = palette.answerColor;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (const line of aLines) {
        ctx.fillText(line, padX + cardPadX, cursorY);
        cursorY += aLineHeight;
      }
      ctx.restore();
    }

    // 5. Minimalist Footer
    ctx.save();
    const footerY = h - padY;
    ctx.fillStyle = palette.mutedColor;
    ctx.font = `500 ${format === "landscape" ? 18 : 20}px 'Figtree', system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(recipient.displayName || recipient.username, padX, footerY);

    ctx.fillStyle = palette.eyebrowColor;
    ctx.font = `600 ${format === "landscape" ? 18 : 20}px 'Figtree', system-ui, sans-serif`;
    ctx.textAlign = "right";
    ctx.fillText(`tinat.et/ask/${recipient.username}`, w - padX, footerY);
    ctx.restore();
  }, [format, theme, question, recipient, fontsReady]);

  useEffect(() => {
    if (isOpen) {
      renderCanvas();
    }
  }, [isOpen, renderCanvas]);

  if (!isOpen) return null;

  async function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setDownloading(true);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png", 1.0)
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tinat-ask-${recipient.username}-${format}.png`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  async function handleCopyImage() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png", 1.0)
      );
      if (!blob) return;
      if (navigator.clipboard && "write" in navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 2200);
      } else {
        await handleDownload();
      }
    } catch {
      await handleDownload();
    }
  }

  async function handleShare() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png", 1.0)
      );
      if (!blob) return;
      const file = new File([blob], `tinat-ask-${recipient.username}-${format}.png`, {
        type: "image/png",
      });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Tinat Ask — ${recipient.displayName}`,
        });
      } else {
        await handleDownload();
      }
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-5">
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col overflow-hidden rounded-md border border-border bg-card sm:max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-border bg-muted/30">
          <span className="text-sm font-bold text-foreground">Create Share Deck</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
            aria-label="Close deck studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Minimalist Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 items-start gap-4 overflow-y-auto overscroll-contain p-3 sm:gap-5 sm:p-6 md:grid-cols-12 md:items-center">
          {/* Controls (Minimal) */}
          <div className="order-1 min-w-0 space-y-4 sm:space-y-5 md:col-span-5 md:order-1">
            <div>
              <span className="text-xs font-semibold text-muted-foreground block mb-2">Format</span>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: "story", label: "Story 9:16", icon: Smartphone },
                  { id: "square", label: "Square 1:1", icon: Square },
                  { id: "portrait", label: "Portrait 4:5", icon: RectangleVertical },
                  { id: "landscape", label: "Wide 16:9", icon: RectangleHorizontal },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = format === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFormat(item.id as DeckFormat)}
                      className={`flex min-h-10 min-w-0 items-center gap-2 rounded-md border px-2.5 py-2 text-left text-[11px] font-medium transition-colors sm:px-3 sm:text-xs ${
                        active
                          ? "border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                          : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-muted-foreground block mb-2">Style</span>
              <div className="grid grid-cols-3 gap-2">
                {(Object.values(PALETTES) as PaletteSpec[]).map((p) => {
                  const active = theme === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTheme(p.id)}
                      className={`flex min-h-10 min-w-0 items-center gap-1.5 rounded-md border px-2 py-2 text-[11px] font-medium transition-colors sm:gap-2 sm:px-2.5 sm:text-xs ${
                        active
                          ? "border-emerald-600 bg-emerald-500/10 text-foreground font-semibold"
                          : "border-border text-muted-foreground hover:text-foreground hover:bg-muted/40"
                      }`}
                    >
                      <span className={`h-3.5 w-3.5 rounded-full border shrink-0 ${p.swatchClass}`} />
                      <span className="truncate">{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="w-full flex items-center justify-center gap-2 rounded-md bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {downloading ? "Exporting..." : "Download PNG"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted transition-colors"
                >
                  {copiedImage ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedImage ? "Copied" : "Copy Image"}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-medium hover:bg-muted transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </button>
              </div>
            </div>
          </div>

          {/* Preview */}
          <div className="order-2 flex min-h-[220px] min-w-0 items-center justify-center rounded-md border border-border bg-muted/20 p-2 sm:min-h-[280px] sm:p-4 md:col-span-7 md:order-2">
            <div
              className={`relative overflow-hidden rounded-md border border-border/80 shadow-md ${
                format === "story"
                  ? "aspect-[9/16] w-full max-w-[240px]"
                  : format === "square"
                  ? "aspect-square w-full max-w-[280px]"
                  : format === "portrait"
                  ? "aspect-[4/5] w-full max-w-[260px]"
                  : "aspect-[16/9] w-full max-w-[360px]"
              }`}
            >
              <canvas ref={canvasRef} className="block h-full w-full object-contain" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
