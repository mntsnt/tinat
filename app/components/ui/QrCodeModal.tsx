"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, QrCode, X } from "lucide-react";
import { Button } from "./Button";

const QR_CODE_SIZE = 640;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load QR image asset: ${src}`));
    image.src = src;
  });
}

async function createBrandedQrDataUrl(url: string): Promise<string> {
  const qrDataUrl = await QRCode.toDataURL(url, {
    width: QR_CODE_SIZE,
    margin: 2,
    color: {
      dark: "#064e3b",
      light: "#ffffff",
    },
    errorCorrectionLevel: "H",
  });
  const qrImage = await loadImage(qrDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = QR_CODE_SIZE;
  canvas.height = QR_CODE_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Unable to prepare branded QR code.");

  context.drawImage(qrImage, 0, 0, QR_CODE_SIZE, QR_CODE_SIZE);

  try {
    const logo = await loadImage("/tinat-mark.png");
    const backingSize = 116;
    const logoSize = 84;
    const center = QR_CODE_SIZE / 2;
    context.fillStyle = "#ffffff";
    context.fillRect(
      center - backingSize / 2,
      center - backingSize / 2,
      backingSize,
      backingSize
    );
    context.drawImage(
      logo,
      center - logoSize / 2,
      center - logoSize / 2,
      logoSize,
      logoSize
    );
    return canvas.toDataURL("image/png");
  } catch (error) {
    console.error("Could not load the Tinat QR logo; using an unbranded QR code.", error);
    return qrDataUrl;
  }
}

interface QrCodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  url: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  filenamePrefix?: string;
}

export function QrCodeModal({
  isOpen,
  onClose,
  url,
  title,
  subtitle = "Scan this QR code with any phone camera to open directly.",
  badgeText = "Tinat",
  filenamePrefix = "tinat-qr",
}: QrCodeModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !url) return;
    let cancelled = false;
    setQrDataUrl("");
    createBrandedQrDataUrl(url)
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl);
      })
      .catch((err) => console.error("QR generation failed:", err));

    return () => {
      cancelled = true;
    };
  }, [isOpen, url]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDownloadCard = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement("canvas");
    canvas.width = 840;
    canvas.height = 1040;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clean white card with subtle emerald border
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = "#d1fae5";
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    // Top badge
    ctx.fillStyle = "#047857";
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(badgeText.toUpperCase(), canvas.width / 2, 86);

    // Title (max 2 lines)
    ctx.fillStyle = "#0f172a";
    ctx.font = "700 34px system-ui, -apple-system, sans-serif";
    const words = title.split(" ");
    const lines: string[] = [];
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > 700 && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 2).forEach((line, idx) => {
      ctx.fillText(line, canvas.width / 2, 142 + idx * 44);
    });

    // Draw QR image
    const img = new Image();
    img.src = qrDataUrl;
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
    });

    const qrSize = 560;
    const qrY = lines.length > 1 ? 236 : 210;
    ctx.drawImage(img, (canvas.width - qrSize) / 2, qrY, qrSize, qrSize);

    // URL footer
    ctx.fillStyle = "#475569";
    ctx.font = "500 20px ui-monospace, SFMono-Regular, monospace";
    const trimmedUrl = url.length > 58 ? `${url.slice(0, 55)}...` : url;
    ctx.fillText(trimmedUrl, canvas.width / 2, qrY + qrSize + 54);

    ctx.fillStyle = "#059669";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("Scan to open", canvas.width / 2, qrY + qrSize + 98);

    const dataUrl = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${filenamePrefix}-qr.png`;
    a.click();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`QR Code for ${title}`}
    >
      <div className="w-full max-w-sm rounded-md border border-border bg-card shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-muted/30">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-bold text-foreground">Share via QR Code</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close QR modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center text-center space-y-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              {badgeText}
            </span>
            <h3 className="text-sm font-bold text-foreground line-clamp-2 mt-0.5">{title}</h3>
            <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
          </div>

          <div className="rounded-md border border-emerald-500/20 bg-white p-3 shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code linking to ${url}`}
                className="h-52 w-52 object-contain"
              />
            ) : (
              <div className="h-52 w-52 flex items-center justify-center text-xs text-slate-500">
                Generating QR...
              </div>
            )}
          </div>

          <div className="w-full rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-[11px] font-mono text-muted-foreground truncate">
            {url}
          </div>

          <div className="grid grid-cols-2 gap-2 w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopy}
              className="gap-1.5 text-xs"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy Link"}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownloadCard}
              disabled={!qrDataUrl}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Download className="h-3.5 w-3.5" />
              Download PNG
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
