"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Sun, Moon, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";

interface Props {
  studyId: string;
  title: string;
  category: string | null;
  researcherName: string;
  institution: string | null;
  rewardCredits: number;
  participantTarget: number;
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED";
  createdAt: Date;
}

type DeckTheme = "day" | "night";

export function AdminStudyAnnouncementDeck({
  studyId,
  title,
  category,
  researcherName,
  institution,
  rewardCredits,
  participantTarget,
  status,
  createdAt,
}: Props) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<DeckTheme>("day");
  const [downloading, setDownloading] = useState(false);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const drawCanvas = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const width = 1200;
    const height = 675;
    canvas.width = width * 2;
    canvas.height = height * 2;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.scale(2, 2);
    ctx.textBaseline = "top";

    const isNight = theme === "night";
    const background = isNight ? "#111827" : "#f7f5ef";
    const foreground = isNight ? "#f8fafc" : "#172033";
    const muted = isNight ? "#aab4c3" : "#64748b";
    const accent = isNight ? "#f59e0b" : "#d97706";
    const grid = isNight ? "rgba(248,250,252,.055)" : "rgba(23,32,51,.065)";

    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const logo = await loadCanvasImage(
      isNight ? "/logo_mark_white_transparent.png" : "/logo_mark_black_transparent.png"
    );

    if (logo) {
      ctx.save();
      ctx.globalAlpha = isNight ? 0.065 : 0.055;
      ctx.drawImage(logo, width - 330, 88, 270, 270);
      ctx.restore();

      ctx.save();
      ctx.drawImage(logo, 60, 42, 34, 34);
      ctx.restore();
    }

    ctx.fillStyle = foreground;
    ctx.font = "800 22px Arial";
    ctx.fillText("TINAT.ET", 104, 46);
    ctx.fillStyle = muted;
    ctx.font = "600 10px Arial";
    ctx.fillText("TINAT HEALTH RESEARCH ECOSYSTEM", 104, 70);

    ctx.fillStyle = muted;
    ctx.font = "600 16px Arial";
    ctx.textAlign = "right";
    ctx.fillText((category || "HEALTH RESEARCH").toUpperCase(), width - 60, 54);
    ctx.textAlign = "left";

    ctx.strokeStyle = isNight ? "rgba(248,250,252,.28)" : "rgba(23,32,51,.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 96);
    ctx.lineTo(width - 60, 96);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = "700 17px Arial";
    ctx.fillText(status === "ACTIVE" ? "NEW STUDY AVAILABLE" : "TINAT STUDY ANNOUNCEMENT", 60, 154);

    const maxWidth = width - 120;
    const titleSize = title.length > 90 ? 40 : title.length > 65 ? 46 : 52;
    ctx.font = `800 ${titleSize}px Arial`;
    const titleLines = wrapCanvasText(ctx, title, maxWidth);
    let titleY = 198;
    titleLines.slice(0, 3).forEach((line) => {
      ctx.fillStyle = foreground;
      ctx.fillText(line, 60, titleY);
      titleY += titleSize * 1.08;
    });

    ctx.fillStyle = muted;
    ctx.font = "600 19px Arial";
    ctx.fillText(`Led by ${researcherName}${institution ? ` · ${institution}` : ""}`, 60, 430);

    ctx.fillStyle = foreground;
    ctx.font = "700 18px Arial";
    const rewardText = rewardCredits > 0 ? `${rewardCredits} TC reward` : "Open participation";
    const targetText = participantTarget > 0 ? `${participantTarget} participant target` : "Open participant target";
    ctx.fillText(rewardText, 60, 486);
    ctx.fillStyle = muted;
    ctx.font = "600 16px Arial";
    ctx.fillText(targetText, 60, 514);

    ctx.strokeStyle = isNight ? "rgba(248,250,252,.28)" : "rgba(23,32,51,.28)";
    ctx.beginPath();
    ctx.moveTo(60, 574);
    ctx.lineTo(width - 60, 574);
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = "600 16px Arial";
    ctx.fillText(createdAt.toLocaleDateString("en-US", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase(), 60, 610);

    ctx.fillStyle = accent;
    ctx.textAlign = "right";
    ctx.font = "700 16px Arial";
    ctx.fillText("TINAT.ET", width - 60, 610);
  }, [theme, title, category, researcherName, institution, rewardCredits, participantTarget, status, createdAt]);

  useEffect(() => {
    if (open) drawCanvas();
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
      link.download = `tinat-study-${theme}-${studyId}.png`;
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
        setTimeout(() => setCopied(false), 2500);
        return;
      }
    } catch (error) {
      console.error("Could not copy announcement image:", error);
    }
    await downloadDeck();
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
      >
        Generate Announcement
      </Button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Study announcement deck"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false);
          }}
          className="fixed inset-0 z-[100] flex h-[100dvh] items-center justify-center isolate bg-black/80 p-2 sm:p-5"
        >
          <div className="relative z-[101] flex max-h-[calc(100dvh-16px)] w-full max-w-5xl flex-col overflow-hidden rounded-lg border border-border bg-card sm:max-h-[94dvh]">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-foreground">Study Announcement</h2>
                <p className="text-xs text-muted-foreground">1200 × 675 · Telegram channel</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close announcement studio"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid min-h-0 flex-1 overflow-y-auto gap-4 p-3 sm:p-5 lg:grid-cols-[260px_minmax(0,1fr)]">
              <div className="min-w-0 space-y-4">
                <div>
                  <p className="mb-2 text-xs font-semibold text-foreground">Theme</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setTheme("day")}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold ${
                        theme === "day"
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Sun className="h-4 w-4" /> Day
                    </button>
                    <button
                      type="button"
                      onClick={() => setTheme("night")}
                      className={`flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-semibold ${
                        theme === "night"
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted"
                      }`}
                    >
                      <Moon className="h-4 w-4" /> Night
                    </button>
                  </div>
                </div>

                <dl className="space-y-2 rounded-md border border-border p-3 text-xs">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Status</dt>
                    <dd className="font-semibold text-foreground">{status}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Reward</dt>
                    <dd className="font-semibold text-foreground">{rewardCredits > 0 ? `${rewardCredits} TC` : "Open"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Target</dt>
                    <dd className="font-semibold text-foreground">{participantTarget > 0 ? participantTarget : "Open"}</dd>
                  </div>
                </dl>

                <div className="grid gap-2">
                  <Button type="button" onClick={downloadDeck} isLoading={downloading} className="w-full gap-2">
                    <Download className="h-4 w-4" /> Download PNG
                  </Button>
                  <Button type="button" variant="outline" onClick={copyDeck} className="w-full gap-2">
                    {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy image"}
                  </Button>
                </div>
              </div>

              <div className="flex min-h-[220px] min-w-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20 p-2 sm:min-h-[280px] sm:p-4">
                <canvas
                  ref={canvasRef}
                  className="block h-auto w-full max-w-full border border-border"
                  aria-label={`${title} announcement preview`}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function loadCanvasImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";

  words.forEach((word) => {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  });
  if (line) lines.push(line);
  return lines;
}
