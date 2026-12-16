"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2, QrCode, Share2 } from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import { QrCodeModal } from "@/app/components/ui/QrCodeModal";

interface StudyShareLinkProps {
  studyId: string;
  studyTitle?: string;
}

export function StudyShareLink({ studyId, studyTitle }: StudyShareLinkProps) {
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [origin, setOrigin] = useState("");

  const sharePath = `/participant/studies/${studyId}`;
  const shareUrl = origin ? `${origin}${sharePath}` : sharePath;

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${sharePath}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  return (
    <section aria-label="Share study" className="space-y-2 border-b border-border pb-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-muted-foreground" />
          <h2 className="text-sm font-medium text-foreground">Share study</h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            onClick={handleCopy}
            className="h-8 gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Link
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setOrigin(window.location.origin);
              setQrOpen(true);
            }}
            className="h-8 gap-1.5 text-xs"
          >
            <QrCode className="h-3.5 w-3.5 text-emerald-600" />
            QR code
          </Button>

          <a
            href={`/participant/studies/${studyId}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open
          </a>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
        <Link2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        <span className="truncate flex-1 select-all">{shareUrl}</span>
      </div>

      <QrCodeModal
        isOpen={qrOpen}
        onClose={() => setQrOpen(false)}
        url={shareUrl}
        title={studyTitle || "Tinat Research Study"}
        badgeText="Tinat Study"
        subtitle="Participants can scan this QR code to open the study questionnaire."
        filenamePrefix={`study-${studyId.slice(0, 8)}`}
      />
    </section>
  );
}
