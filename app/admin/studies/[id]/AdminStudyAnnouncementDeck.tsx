"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Copy,
  Download,
  LayoutTemplate,
  Loader2,
  RectangleHorizontal,
  RectangleVertical,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";

type DeckTheme = "day" | "night" | "emerald" | "slate" | "mono";
type DeckFormat = "story" | "square" | "portrait" | "landscape";
type DeckLayout = "card" | "open";

interface Props {
  studyId: string;
  title: string;
  category: string | null;
  researcherName: string;
  institution: string | null;
  rewardCredits: number;
  participantTarget: number;
  questionCount?: number;
  estimatedMinutes?: number | null;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED";
  createdAt: Date;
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
  titleColor: string;
  bodyColor: string;
  mutedColor: string;
  accentColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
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
    titleColor: "#0f172a",
    bodyColor: "#334155",
    mutedColor: "#64748b",
    accentColor: "#059669",
    pillBg: "rgba(16, 185, 129, 0.08)",
    pillBorder: "rgba(5, 150, 105, 0.22)",
    pillText: "#047857",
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
    titleColor: "#f8fafc",
    bodyColor: "#cbd5e1",
    mutedColor: "#8b98a8",
    accentColor: "#10b981",
    pillBg: "rgba(16, 185, 129, 0.14)",
    pillBorder: "rgba(52, 211, 153, 0.25)",
    pillText: "#6ee7b7",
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
    titleColor: "#ffffff",
    bodyColor: "#d1fae5",
    mutedColor: "#86d5b8",
    accentColor: "#34d399",
    pillBg: "rgba(52, 211, 153, 0.15)",
    pillBorder: "rgba(167, 243, 208, 0.26)",
    pillText: "#a7f3d0",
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
    titleColor: "#0f172a",
    bodyColor: "#334155",
    mutedColor: "#64748b",
    accentColor: "#0d9488",
    pillBg: "rgba(13, 148, 136, 0.08)",
    pillBorder: "rgba(13, 148, 136, 0.22)",
    pillText: "#0f766e",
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
    titleColor: "#fafafa",
    bodyColor: "#d4d4d8",
    mutedColor: "#71717a",
    accentColor: "#e4e4e7",
    pillBg: "rgba(255, 255, 255, 0.06)",
    pillBorder: "rgba(255, 255, 255, 0.16)",
    pillText: "#e4e4e7",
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
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    ctx.restore();
    return [];
  }
  const lines: string[] = [];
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

function getStatusEyebrow(status: Props["status"]): string {
  switch (status) {
    case "ACTIVE":
      return "NEW STUDY OPEN";
    case "PAUSED":
      return "STUDY PAUSED";
    case "COMPLETED":
      return "STUDY COMPLETED";
    default:
      return "STUDY ANNOUNCEMENT";
  }
}

export function AdminStudyAnnouncementDeck({
  studyId,
  title,
  category,
  researcherName,
  institution,
  rewardCredits,
  participantTarget,
  questionCount,
  estimatedMinutes,
  status,
  createdAt,
}: Props) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<DeckFormat>("landscape");
  const [theme, setTheme] = useState<DeckTheme>("day");
  const [layout, setLayout] = useState<DeckLayout>("card");
  const [showLink, setShowLink] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fontsReady, setFontsReady] = useState(false);
  const [channelName, setChannelName] = useState("@tinat_et");
  const [telegramConfigured, setTelegramConfigured] = useState(false);
  const [postingTelegram, setPostingTelegram] = useState(false);
  const [postedTelegram, setPostedTelegram] = useState(false);
  const [telegramError, setTelegramError] = useState("");
  const [caption, setCaption] = useState(() => {
    const reward = rewardCredits > 0 ? `${rewardCredits} TC reward` : "Open participation";
    const target = participantTarget > 0 ? ` · Target: ${participantTarget}` : "";
    const duration = estimatedMinutes ? ` · ~${estimatedMinutes} min` : "";
    return [
      title,
      category || "Health Research",
      `Led by ${researcherName}${institution ? ` · ${institution}` : ""}`,
      `${reward}${target}${duration}`,
    ].join("\n");
  });

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch(`/api/admin/studies/${studyId}/telegram-announce`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; channel?: string } | null) => {
        if (!active || !data) return;
        setTelegramConfigured(Boolean(data.configured));
        if (data.channel) setChannelName(data.channel);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open, studyId]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready.then(() => setFontsReady(true)).catch(() => setFontsReady(true));
    } else {
      setFontsReady(true);
    }
  }, []);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dims: Record<DeckFormat, { w: number; h: number; padX: number; padY: number }> = {
      landscape: { w: 1200, h: 675, padX: 76, padY: 54 },
      portrait: { w: 1080, h: 1350, padX: 92, padY: 96 },
      square: { w: 1080, h: 1080, padX: 88, padY: 84 },
      story: { w: 1080, h: 1920, padX: 96, padY: 132 },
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
    const isWide = format === "landscape";
    const headingFontFamily = "'Outfit', 'Noto Sans Ethiopic', system-ui, -apple-system, sans-serif";
    const bodyFontFamily = "'Figtree', 'Noto Sans Ethiopic', system-ui, -apple-system, sans-serif";

    // 1. Editorial gradient background + soft radial emerald glow
    const bgGrad = ctx.createLinearGradient(0, 0, w * 0.35, h);
    bgGrad.addColorStop(0, palette.bgTop);
    bgGrad.addColorStop(1, palette.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(
      w * 0.5,
      h * 0.12,
      20,
      w * 0.5,
      h * 0.12,
      Math.max(w, h) * 0.72
    );
    glow.addColorStop(0, palette.glowColor);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // 2. Minimal editorial top bar
    const headerY = padY;
    const headerMarkSize = isWide ? 26 : 30;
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
    ctx.font = `600 ${isWide ? 17 : 19}px ${headingFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("TINAT STUDY", padX + headerMarkSize + 15, headerY + headerMarkSize / 2 + 1);

    ctx.fillStyle = palette.mutedColor;
    ctx.font = `500 ${isWide ? 15 : 17}px ${bodyFontFamily}`;
    ctx.textAlign = "right";
    const headerRight = (category || "Health Research").toUpperCase();
    ctx.fillText(headerRight, w - padX, headerY + headerMarkSize / 2 + 1);
    ctx.restore();

    const headerBottom = headerY + headerMarkSize + (isWide ? 26 : 44);
    if (layout === "open") {
      ctx.save();
      ctx.fillStyle = palette.hairlineColor;
      ctx.fillRect(padX, headerY + headerMarkSize + (isWide ? 16 : 26), w - padX * 2, 1.5);
      ctx.restore();
    }

    // 3. Adaptive title + metadata pills layout
    const footerHeight = isWide ? 48 : 64;
    const footerTop = h - padY - footerHeight;
    const availableHeight = footerTop - headerBottom;

    const cardWidth = w - padX * 2;
    const cardPadX = layout === "card" ? (isWide ? 56 : 64) : 0;
    const cardPadY = layout === "card" ? (isWide ? 44 : 64) : 20;
    const innerWidth = cardWidth - cardPadX * 2;

    const pills: string[] = [
      rewardCredits > 0 ? `${rewardCredits} TC reward` : "Open participation",
      participantTarget > 0 ? `${participantTarget} target` : "Open target",
    ];
    if (typeof questionCount === "number" && questionCount > 0) {
      pills.push(`${questionCount} questions`);
    }
    if (typeof estimatedMinutes === "number" && estimatedMinutes > 0) {
      pills.push(`~${estimatedMinutes} min`);
    }

    const baseTitleSize =
      layout === "open"
        ? format === "landscape"
          ? 48
          : format === "square"
            ? 56
            : format === "portrait"
              ? 60
              : 64
        : format === "landscape"
          ? 42
          : format === "square"
            ? 48
            : format === "portrait"
              ? 52
              : 56;

    const dateLabel = createdAt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const pillFontSize = isWide ? 15 : 17;
    const pillFont = `600 ${pillFontSize}px ${bodyFontFamily}`;
    const pillHeight = isWide ? 36 : 42;
    const pillPadX = isWide ? 16 : 20;
    const pillGap = isWide ? 10 : 12;

    // Measure wrapped pill rows
    const computePillRows = (maxRowWidth: number): Array<Array<{ label: string; w: number }>> => {
      ctx.save();
      ctx.font = pillFont;
      const rows: Array<Array<{ label: string; w: number }>> = [];
      let currentRow: Array<{ label: string; w: number }> = [];
      let rowWidth = 0;

      for (const label of pills) {
        const chipW = Math.ceil(ctx.measureText(label).width) + pillPadX * 2;
        const needed = currentRow.length === 0 ? chipW : pillGap + chipW;
        if (currentRow.length > 0 && rowWidth + needed > maxRowWidth) {
          rows.push(currentRow);
          currentRow = [{ label, w: chipW }];
          rowWidth = chipW;
        } else {
          currentRow.push({ label, w: chipW });
          rowWidth += needed;
        }
      }
      if (currentRow.length > 0) rows.push(currentRow);
      ctx.restore();
      return rows;
    };

    const pillRows = computePillRows(innerWidth);
    const pillsBlockHeight =
      pillRows.length * pillHeight + Math.max(0, pillRows.length - 1) * pillGap;

    let titleSize = baseTitleSize;
    let titleLines: string[] = [];
    let titleLineHeight = 0;
    let sectionGap = isWide ? 26 : 36;
    let eyebrowH = isWide ? 30 : 38;
    const sublineH = isWide ? 24 : 28;
    let totalBlockHeight = 0;

    for (let attempt = 0; attempt < 9; attempt++) {
      const titleFont = `700 ${titleSize}px ${headingFontFamily}`;
      titleLineHeight = Math.round(titleSize * 1.18);
      titleLines = wrapTextLines(ctx, title, innerWidth, titleFont);
      if (titleLines.length > 4) {
        titleLines = [
          ...titleLines.slice(0, 3),
          `${titleLines[3].replace(/[.,;:!?-]*$/, "")}…`,
        ];
      }

      const titleBlock = eyebrowH + titleLines.length * titleLineHeight;
      const dividerBlock = layout === "card" ? 20 : 12;
      const metaBlock = sectionGap + dividerBlock + pillsBlockHeight + 16 + sublineH;
      totalBlockHeight = cardPadY * 2 + titleBlock + metaBlock;

      if (totalBlockHeight <= availableHeight * 0.92 || titleSize <= 24) {
        break;
      }
      titleSize = Math.round(titleSize * 0.88);
      sectionGap = Math.max(16, Math.round(sectionGap * 0.9));
      eyebrowH = Math.max(24, Math.round(eyebrowH * 0.92));
    }

    const blockY = headerBottom + Math.max(0, (availableHeight - totalBlockHeight) / 2);

    if (layout === "card") {
      ctx.save();
      ctx.shadowColor = palette.cardShadow;
      ctx.shadowBlur = 48;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 20;
      drawRoundedRect(ctx, padX, blockY, cardWidth, totalBlockHeight, isWide ? 22 : 28);
      ctx.fillStyle = palette.cardBg;
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, padX, blockY, cardWidth, totalBlockHeight, isWide ? 22 : 28);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = palette.cardBorder;
      ctx.stroke();
      ctx.restore();
    }

    const textStartX = padX + cardPadX;
    let cursorY = blockY + cardPadY;

    // Status eyebrow
    ctx.save();
    ctx.fillStyle = palette.eyebrowColor;
    ctx.font = `700 ${isWide ? 13 : 15}px ${bodyFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(getStatusEyebrow(status), textStartX, cursorY);
    ctx.restore();
    cursorY += eyebrowH;

    // Study title
    ctx.save();
    ctx.font = `700 ${titleSize}px ${headingFontFamily}`;
    ctx.fillStyle = palette.titleColor;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    if (layout === "open") {
      const barHeight = titleLines.length * titleLineHeight;
      ctx.fillStyle = palette.accentColor;
      drawRoundedRect(ctx, textStartX, cursorY + 4, 4, Math.max(24, barHeight - 8), 2);
      ctx.fill();
      ctx.fillStyle = palette.titleColor;
      for (const line of titleLines) {
        ctx.fillText(line, textStartX + 26, cursorY);
        cursorY += titleLineHeight;
      }
    } else {
      for (const line of titleLines) {
        ctx.fillText(line, textStartX, cursorY);
        cursorY += titleLineHeight;
      }
    }
    ctx.restore();

    // Divider line + accent pip
    cursorY += sectionGap;
    if (layout === "card") {
      ctx.save();
      ctx.fillStyle = palette.hairlineColor;
      ctx.fillRect(textStartX, cursorY, innerWidth, 1.5);
      ctx.fillStyle = palette.accentColor;
      drawRoundedRect(ctx, textStartX, cursorY - 0.5, 44, 2.5, 1.5);
      ctx.fill();
      ctx.restore();
      cursorY += 20;
    } else {
      cursorY += 12;
    }

    // Metadata pills
    ctx.save();
    ctx.font = pillFont;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (const row of pillRows) {
      let chipX = textStartX;
      for (const chip of row) {
        drawRoundedRect(ctx, chipX, cursorY, chip.w, pillHeight, pillHeight / 2);
        ctx.fillStyle = palette.pillBg;
        ctx.fill();
        ctx.lineWidth = 1;
        ctx.strokeStyle = palette.pillBorder;
        ctx.stroke();

        ctx.fillStyle = palette.pillText;
        ctx.fillText(chip.label, chipX + pillPadX, cursorY + pillHeight / 2 + 0.5);
        chipX += chip.w + pillGap;
      }
      cursorY += pillHeight + pillGap;
    }
    ctx.restore();

    // Subtle date & institution note
    cursorY += 16 - pillGap;
    ctx.save();
    ctx.fillStyle = palette.mutedColor;
    ctx.font = `500 ${isWide ? 15 : 17}px ${bodyFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    const metaLine = institution ? `${institution}  ·  ${dateLabel}` : `Published ${dateLabel}`;
    ctx.fillText(metaLine, textStartX, cursorY);
    ctx.restore();

    // 4. Minimalist attribution footer
    const footerCenterY = h - padY - (isWide ? 18 : 22);
    const avatarSize = isWide ? 36 : 44;
    const avatarX = padX;
    const avatarY = footerCenterY - avatarSize / 2;

    ctx.save();
    ctx.beginPath();
    ctx.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.fillStyle = palette.avatarBg;
    ctx.fill();
    ctx.fillStyle = palette.avatarText;
    ctx.font = `700 ${isWide ? 14 : 16}px ${headingFontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      getInitials(researcherName),
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2 + 1
    );
    ctx.restore();

    ctx.save();
    ctx.fillStyle = palette.titleColor;
    ctx.font = `600 ${isWide ? 17 : 19}px ${headingFontFamily}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(researcherName, avatarX + avatarSize + 14, footerCenterY);

    if (showLink) {
      ctx.fillStyle = palette.mutedColor;
      ctx.font = `500 ${isWide ? 16 : 18}px ${bodyFontFamily}`;
      ctx.textAlign = "right";
      ctx.fillText("tinat.et", w - padX, footerCenterY);
    }
    ctx.restore();
  }, [
    format,
    theme,
    layout,
    showLink,
    title,
    category,
    researcherName,
    institution,
    rewardCredits,
    participantTarget,
    questionCount,
    estimatedMinutes,
    status,
    createdAt,
    fontsReady,
  ]);

  useEffect(() => {
    if (open) {
      drawCanvas();
    }
  }, [open, drawCanvas]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  async function canvasBlob() {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png", 1));
  }

  async function downloadDeck() {
    setDownloading(true);
    try {
      const blob = await canvasBlob();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `tinat-study-${studyId}-${format}-${theme}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  }

  async function copyDeck() {
    try {
      const blob = await canvasBlob();
      if (!blob) return;
      if (
        navigator.clipboard &&
        "write" in navigator.clipboard &&
        typeof ClipboardItem !== "undefined"
      ) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
        return;
      }
    } catch (error) {
      console.error("Could not copy announcement image:", error);
    }
    await downloadDeck();
  }

  async function shareDeck() {
    try {
      const blob = await canvasBlob();
      if (!blob) return;
      const file = new File(
        [blob],
        `tinat-study-${studyId}-${format}-${theme}.png`,
        { type: "image/png" }
      );
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: `Tinat Study — ${title}`,
        });
        return;
      }
    } catch {}
    await downloadDeck();
  }

  async function postToTelegramChannel() {
    setPostingTelegram(true);
    setTelegramError("");
    setPostedTelegram(false);
    try {
      const blob = await canvasBlob();
      if (!blob) {
        throw new Error("Could not render announcement image.");
      }
      const form = new FormData();
      form.append("image", blob, `tinat-study-${studyId}-${format}-${theme}.png`);
      form.append("caption", caption.trim());

      const res = await fetch(`/api/admin/studies/${studyId}/telegram-announce`, {
        method: "POST",
        body: form,
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; channel?: string; error?: string }
        | null;
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Failed to post to ${channelName}.`);
      }
      setPostedTelegram(true);
      window.setTimeout(() => setPostedTelegram(false), 4000);
    } catch (err) {
      setTelegramError(
        err instanceof Error ? err.message : `Failed to post to ${channelName}.`
      );
    } finally {
      setPostingTelegram(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="gap-1.5"
      >
        <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        Generate Announcement
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Study announcement deck"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-5"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl sm:max-h-[92vh]"
            >
              {/* Minimal Studio Header */}
              <div className="flex items-center justify-between border-b border-border/70 px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-sm font-semibold tracking-tight text-foreground">
                    Announcement Deck Studio
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Close announcement studio"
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
                        { id: "landscape", label: "Wide 16:9", icon: RectangleHorizontal },
                        { id: "portrait", label: "Portrait 4:5", icon: RectangleVertical },
                        { id: "square", label: "Square 1:1", icon: Square },
                        { id: "story", label: "Story 9:16", icon: Smartphone },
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
                                ? "border-emerald-600/50 bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300"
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
                              ? "bg-background font-semibold text-foreground shadow-2xs"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <LayoutTemplate className="h-3.5 w-3.5" />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Palette */}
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
                                ? "border-emerald-600/50 bg-emerald-500/10 font-semibold text-foreground"
                                : "border-border bg-background/60 text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                            }`}
                          >
                            <span
                              className={`h-3.5 w-3.5 shrink-0 rounded-full border ${p.swatchClass}`}
                            />
                            <span>{p.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Footer Link Toggle */}
                  <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5 text-xs">
                    <span className="font-medium text-foreground">Show tinat.et in footer</span>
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
                      onClick={downloadDeck}
                      disabled={downloading}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-xs font-semibold text-background transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-50 sm:text-sm"
                    >
                      <Download className="h-4 w-4" />
                      {downloading ? "Exporting PNG…" : "Download PNG (2x)"}
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={copyDeck}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copied ? "Copied" : "Copy Image"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={shareDeck}
                        className="flex h-9 items-center justify-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>
                    </div>

                    {telegramConfigured && (
                      <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Telegram ({channelName})
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {caption.length}/1000
                          </span>
                        </div>
                        <textarea
                          value={caption}
                          onChange={(e) => setCaption(e.target.value)}
                          maxLength={1000}
                          rows={3}
                          aria-label="Telegram post caption"
                          className="w-full resize-none rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <button
                          type="button"
                          onClick={postToTelegramChannel}
                          disabled={postingTelegram}
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {postingTelegram ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : postedTelegram ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {postingTelegram
                              ? `Posting to ${channelName}…`
                              : postedTelegram
                                ? `Posted to ${channelName}`
                                : `Post to ${channelName}`}
                          </span>
                        </button>
                        {telegramError && (
                          <p className="rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
                            {telegramError}
                          </p>
                        )}
                      </div>
                    )}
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
                            : "aspect-[16/9] w-full max-w-[440px]"
                    }`}
                  >
                    <canvas
                      ref={canvasRef}
                      className="block h-full w-full object-contain"
                      aria-label={`${title} announcement preview`}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
