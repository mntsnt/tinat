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
  LayoutTemplate,
  Sparkles,
} from "lucide-react";

export type DeckTheme = "day" | "night" | "emerald" | "slate" | "mono";
export type DeckFormat = "story" | "square" | "portrait" | "landscape";
export type DeckLayout = "card" | "open";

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
  glowColor: string;
  cardBg: string;
  cardBorder: string;
  cardShadow: string;
  hairlineColor: string;
  eyebrowColor: string;
  questionColor: string;
  answerColor: string;
  mutedColor: string;
  accentColor: string;
  avatarBg: string;
  avatarText: string;
  swatchClass: string;
}

const PALETTES: Record<DeckTheme, PaletteSpec> = {
  day: {
    id: "day",
    label: "Paper",
    bgTop: "#fafaf8",
    bgBottom: "#f1f0eb",
    glowColor: "rgba(16, 185, 129, 0.06)",
    cardBg: "#ffffff",
    cardBorder: "rgba(15, 23, 42, 0.07)",
    cardShadow: "rgba(15, 23, 42, 0.06)",
    hairlineColor: "rgba(15, 23, 42, 0.08)",
    eyebrowColor: "#047857",
    questionColor: "#0f172a",
    answerColor: "#334155",
    mutedColor: "#64748b",
    accentColor: "#059669",
    avatarBg: "#ecfdf5",
    avatarText: "#047857",
    swatchClass: "bg-[#fafaf8] border-slate-300",
  },
  night: {
    id: "night",
    label: "Ink",
    bgTop: "#111519",
    bgBottom: "#090b0e",
    glowColor: "rgba(16, 185, 129, 0.08)",
    cardBg: "rgba(255, 255, 255, 0.035)",
    cardBorder: "rgba(255, 255, 255, 0.08)",
    cardShadow: "rgba(0, 0, 0, 0.35)",
    hairlineColor: "rgba(255, 255, 255, 0.08)",
    eyebrowColor: "#34d399",
    questionColor: "#f8fafc",
    answerColor: "#cbd5e1",
    mutedColor: "#8b98a8",
    accentColor: "#10b981",
    avatarBg: "rgba(16, 185, 129, 0.14)",
    avatarText: "#6ee7b7",
    swatchClass: "bg-[#111519] border-slate-600",
  },
  emerald: {
    id: "emerald",
    label: "Forest",
    bgTop: "#062b22",
    bgBottom: "#031813",
    glowColor: "rgba(52, 211, 153, 0.10)",
    cardBg: "rgba(255, 255, 255, 0.045)",
    cardBorder: "rgba(167, 243, 208, 0.14)",
    cardShadow: "rgba(0, 0, 0, 0.28)",
    hairlineColor: "rgba(167, 243, 208, 0.14)",
    eyebrowColor: "#6ee7b7",
    questionColor: "#ffffff",
    answerColor: "#d1fae5",
    mutedColor: "#86d5b8",
    accentColor: "#34d399",
    avatarBg: "rgba(52, 211, 153, 0.16)",
    avatarText: "#a7f3d0",
    swatchClass: "bg-[#062b22] border-emerald-500/40",
  },
  slate: {
    id: "slate",
    label: "Slate",
    bgTop: "#f3f6fa",
    bgBottom: "#e7edf5",
    glowColor: "rgba(14, 116, 144, 0.06)",
    cardBg: "#ffffff",
    cardBorder: "rgba(15, 23, 42, 0.06)",
    cardShadow: "rgba(15, 23, 42, 0.055)",
    hairlineColor: "rgba(15, 23, 42, 0.08)",
    eyebrowColor: "#0f766e",
    questionColor: "#0f172a",
    answerColor: "#334155",
    mutedColor: "#64748b",
    accentColor: "#0d9488",
    avatarBg: "#f0fdfa",
    avatarText: "#0f766e",
    swatchClass: "bg-[#e7edf5] border-slate-300",
  },
  mono: {
    id: "mono",
    label: "Mono",
    bgTop: "#0a0a0a",
    bgBottom: "#000000",
    glowColor: "rgba(255, 255, 255, 0.035)",
    cardBg: "rgba(255, 255, 255, 0.03)",
    cardBorder: "rgba(255, 255, 255, 0.12)",
    cardShadow: "rgba(0, 0, 0, 0.5)",
    hairlineColor: "rgba(255, 255, 255, 0.12)",
    eyebrowColor: "#d4d4d8",
    questionColor: "#fafafa",
    answerColor: "#d4d4d8",
    mutedColor: "#71717a",
    accentColor: "#e4e4e7",
    avatarBg: "rgba(255, 255, 255, 0.10)",
    avatarText: "#fafafa",
    swatchClass: "bg-black border-zinc-600",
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

function getInitials(name: string): string {
  return (name || "T")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function QuestionDeckModal({
  isOpen,
  onClose,
  question,
  recipient,
}: QuestionDeckModalProps) {
  const [format, setFormat] = useState<DeckFormat>("portrait");
  const [theme, setTheme] = useState<DeckTheme>("day");
  const [layout, setLayout] = useState<DeckLayout>("card");
  const [showLink, setShowLink] = useState(true);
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

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dims: Record<DeckFormat, { w: number; h: number; padX: number; padY: number }> = {
      story: { w: 1080, h: 1920, padX: 96, padY: 132 },
      portrait: { w: 1080, h: 1350, padX: 92, padY: 96 },
      square: { w: 1080, h: 1080, padX: 88, padY: 84 },
      landscape: { w: 1200, h: 675, padX: 76, padY: 54 },
    };

    const cfg = dims[format];
    const scale = 2; // Crisp 2x high-DPI export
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
    const headingFontFamily = "'Outfit', 'Noto Sans Ethiopic', system-ui, -apple-system, sans-serif";
    const bodyFontFamily = "'Figtree', 'Noto Sans Ethiopic', system-ui, -apple-system, sans-serif";

    // 1. Refined Editorial Background + Soft Ambient Radial Glow
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.35, h);
    bgGrad.addColorStop(0, palette.bgTop);
    bgGrad.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w * 0.5, h * 0.12, 20, w * 0.5, h * 0.12, Math.max(w, h) * 0.72);
    glow.addColorStop(0, palette.glowColor);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 2. Minimal Top Editorial Header
    const headerY = padY;
    const headerMarkSize = format === "landscape" ? 26 : 30;
    drawTinatMatrixMark(
      ctx,
      padX,
      headerY,
      headerMarkSize,
      palette.accentColor,
      palette.hairlineColor
    );

    ctx.save();
    ctx.fillStyle = palette.mutedColor;
    ctx.font = `600 ${format === "landscape" ? 17 : 19}px ${headingFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("TINAT ASK", padX + headerMarkSize + 15, headerY + headerMarkSize / 2 + 1);

    ctx.fillStyle = palette.mutedColor;
    ctx.font = `500 ${format === "landscape" ? 17 : 19}px ${bodyFontFamily}`;
    ctx.textAlign = "right";
    ctx.fillText(`@${recipient.username}`, w - padX, headerY + headerMarkSize / 2 + 1);
    ctx.restore();

    // Optional hairline rule for Open Canvas layout
    const headerBottom = headerY + headerMarkSize + (format === "landscape" ? 26 : 44);
    if (layout === "open") {
      ctx.save();
      ctx.fillStyle = palette.hairlineColor;
      ctx.fillRect(padX, headerY + headerMarkSize + (format === "landscape" ? 16 : 26), w - padX * 2, 1.5);
      ctx.restore();
    }

    // 3. Adaptive Typography Layout
    const footerHeight = format === "landscape" ? 48 : 64;
    const footerTop = h - padY - footerHeight;
    const availableHeight = footerTop - headerBottom;

    const cardWidth = w - padX * 2;
    const cardPadX = layout === "card" ? (format === "landscape" ? 56 : 64) : 0;
    const cardPadY = layout === "card" ? (format === "landscape" ? 42 : 64) : 20;
    const innerWidth = cardWidth - cardPadX * 2;

    const answerText = (question.answerText || "").trim();
    const baseQSize =
      layout === "open"
        ? format === "landscape" ? 40 : format === "square" ? 50 : format === "portrait" ? 54 : 58
        : format === "landscape" ? 36 : format === "square" ? 44 : format === "portrait" ? 46 : 50;
    const baseASize =
      format === "landscape" ? 24 : format === "square" ? 30 : format === "portrait" ? 32 : 34;

    let qSize = baseQSize;
    let aSize = baseASize;
    let qLines: string[] = [];
    let aLines: string[] = [];
    let qLineHeight = 0;
    let aLineHeight = 0;
    let sectionGap = format === "landscape" ? 24 : 36;
    let eyebrowH = format === "landscape" ? 30 : 38;
    let totalBlockHeight = 0;

    for (let attempt = 0; attempt < 9; attempt++) {
      const qFont = `700 ${qSize}px ${headingFontFamily}`;
      const aFont = `400 ${aSize}px ${bodyFontFamily}`;
      qLineHeight = Math.round(qSize * 1.24);
      aLineHeight = Math.round(aSize * 1.48);
      qLines = wrapTextLines(ctx, question.questionText, innerWidth, qFont);
      aLines = answerText
        ? wrapTextLines(
            ctx,
            answerText,
            layout === "open" ? innerWidth - 28 : innerWidth,
            aFont
          )
        : [];

      const qBlock = eyebrowH + qLines.length * qLineHeight;
      const aBlock = aLines.length > 0 ? sectionGap + (layout === "card" ? 20 : 0) + aLines.length * aLineHeight : 0;
      totalBlockHeight = cardPadY * 2 + qBlock + aBlock;

      if (totalBlockHeight <= availableHeight * 0.92 || qSize <= 22) {
        break;
      }
      qSize = Math.round(qSize * 0.88);
      aSize = Math.round(aSize * 0.88);
      sectionGap = Math.max(16, Math.round(sectionGap * 0.9));
      eyebrowH = Math.max(24, Math.round(eyebrowH * 0.92));
    }

    const blockY = headerBottom + Math.max(0, (availableHeight - totalBlockHeight) / 2);

    // Draw floating editorial card when layout === "card"
    if (layout === "card") {
      ctx.save();
      ctx.shadowColor = palette.cardShadow;
      ctx.shadowBlur = 48;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 20;
      drawRoundedRect(ctx, padX, blockY, cardWidth, totalBlockHeight, format === "landscape" ? 22 : 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, padX, blockY, cardWidth, totalBlockHeight, format === "landscape" ? 22 : 28);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();
    }

    const textStartX = padX + cardPadX;
    let cursorY = blockY + cardPadY;

    // Subtle "QUESTION" eyebrow label
    ctx.save();
    ctx.fillStyle = palette.eyebrowColor;
    ctx.font = `700 ${format === "landscape" ? 13 : 15}px ${bodyFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("QUESTION", textStartX, cursorY);
    ctx.restore();
    cursorY += eyebrowH;

    // Question Heading
    ctx.save();
    ctx.font = `700 ${qSize}px ${headingFontFamily}`;
    ctx.fillStyle = palette.questionColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    for (const line of qLines) {
      ctx.fillText(line, textStartX, cursorY);
      cursorY += qLineHeight;
    }
    ctx.restore();

    // Answer Block
    if (aLines.length > 0) {
      cursorY += sectionGap;
      if (layout === "card") {
        // Minimal thin divider line + short accent pip
        ctx.save();
        ctx.fillStyle = palette.hairlineColor;
        ctx.fillRect(textStartX, cursorY, innerWidth, 1.5);
        ctx.fillStyle = palette.accentColor;
        drawRoundedRect(ctx, textStartX, cursorY - 0.5, 44, 2.5, 1.5);
        ctx.fill();
        ctx.restore();
        cursorY += 20;

        ctx.save();
        ctx.font = `400 ${aSize}px ${bodyFontFamily}`;
        ctx.fillStyle = palette.answerColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        for (const line of aLines) {
          ctx.fillText(line, textStartX, cursorY);
          cursorY += aLineHeight;
        }
        ctx.restore();
      } else {
        // Open Canvas: clean vertical editorial quote bar
        const answerHeight = aLines.length * aLineHeight;
        ctx.save();
        ctx.fillStyle = palette.accentColor;
        drawRoundedRect(ctx, textStartX, cursorY + 4, 4, Math.max(24, answerHeight - 8), 2);
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.font = `400 ${aSize}px ${bodyFontFamily}`;
        ctx.fillStyle = palette.answerColor;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        for (const line of aLines) {
          ctx.fillText(line, textStartX + 28, cursorY);
          cursorY += aLineHeight;
        }
        ctx.restore();
      }
    }

    // 4. Minimalist Attribution Footer
    const footerCenterY = h - padY - (format === "landscape" ? 18 : 22);
    const avatarSize = format === "landscape" ? 36 : 44;
    const avatarX = padX;
    const avatarY = footerCenterY - avatarSize / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = palette.avatarBg;
    ctx.fill();
    ctx.fillStyle = palette.avatarText;
    ctx.font = `700 ${format === "landscape" ? 14 : 16}px ${headingFontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      getInitials(recipient.displayName || recipient.username),
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2 + 1
    );
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.questionColor;
    ctx.font = `600 ${format === "landscape" ? 17 : 19}px ${headingFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      recipient.displayName || recipient.username,
      avatarX + avatarSize + 14,
      footerCenterY
    );

    if (showLink) {
      ctx.fillStyle = palette.mutedColor;
      ctx.font = `500 ${format === "landscape" ? 16 : 18}px ${bodyFontFamily}`;
      ctx.textAlign = "right";
      ctx.fillText(`tinat.et/ask/${recipient.username}`, w - padX, footerCenterY);
    }
    ctx.restore();
  }, [format, theme, layout, showLink, question, recipient, fontsReady]);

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
      a.download = `tinat-ask-${recipient.username}-${format}-${theme}.png`;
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
      if (
        navigator.clipboard &&
        "write" in navigator.clipboard &&
        typeof ClipboardItem !== "undefined"
      ) {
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
      const file = new File(
        [blob],
        `tinat-ask-${recipient.username}-${format}-${theme}.png`,
        { type: "image/png" }
      );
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
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Share Deck"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:max-h-[92vh]"
      >
        {/* Minimal Studio Header */}
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-semibold tracking-tight text-foreground">
              Answer Deck Studio
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            aria-label="Close deck studio"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Studio Split Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto overscroll-contain p-4 sm:p-6 md:grid-cols-12 md:items-center">
          {/* Controls */}
          <div className="min-w-0 space-y-5 md:col-span-5">
            {/* Format */}
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Format
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: "portrait", label: "Portrait 4:5", icon: RectangleVertical },
                  { id: "story", label: "Story 9:16", icon: Smartphone },
                  { id: "square", label: "Square 1:1", icon: Square },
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
                      className={`flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-all ${
                        active
                          ? "border-emerald-600/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold"
                          : "border-border bg-background/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layout */}
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Layout
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-muted/30 p-1">
                {(
                  [
                    { id: "card", label: "Editorial Card" },
                    { id: "open", label: "Open Canvas" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={layout === item.id}
                    onClick={() => setLayout(item.id)}
                    className={`flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-all ${
                      layout === item.id
                        ? "bg-background text-foreground shadow-2xs font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <LayoutTemplate className="h-3.5 w-3.5" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Palette */}
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Palette
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.values(PALETTES) as PaletteSpec[]).map((p) => {
                  const active = theme === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTheme(p.id)}
                      className={`inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-all ${
                        active
                          ? "border-emerald-600/50 bg-emerald-500/10 text-foreground font-semibold"
                          : "border-border bg-background/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      <span
                        className={`h-3.5 w-3.5 rounded-full border shrink-0 ${p.swatchClass}`}
                      />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Link Toggle */}
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-foreground">Show Ask link in footer</span>
              <input
                type="checkbox"
                checked={showLink}
                onChange={(e) => setShowLink(e.target.checked)}
                className="h-4 w-4 rounded border-input text-emerald-600"
              />
            </label>

            {/* Actions */}
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleDownload}
                disabled={downloading}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-xs sm:text-sm font-semibold text-background transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {downloading ? "Exporting PNG…" : "Download PNG (2x)"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyImage}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  {copiedImage ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copiedImage ? "Copied" : "Copy Image"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Preview Stage */}
          <div className="flex min-h-[260px] min-w-0 items-center justify-center rounded-2xl border border-border/70 bg-muted/25 p-4 sm:min-h-[360px] sm:p-6 md:col-span-7">
            <div
              className={`relative overflow-hidden rounded-xl border border-border/60 shadow-xl transition-all ${
                format === "story"
                  ? "aspect-[9/16] w-full max-w-[235px]"
                  : format === "square"
                    ? "aspect-square w-full max-w-[300px]"
                    : format === "portrait"
                      ? "aspect-[4/5] w-full max-w-[275px]"
                      : "aspect-[16/9] w-full max-w-[420px]"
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
