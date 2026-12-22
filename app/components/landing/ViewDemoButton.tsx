"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Play, X, ExternalLink } from "lucide-react";
import { Button } from "../ui/Button";

const DEMO_VIDEO_ID = "T3CD-YTRSPo";
const DEMO_WATCH_URL = `https://youtu.be/${DEMO_VIDEO_ID}`;
const DEMO_EMBED_URL = `https://www.youtube.com/embed/${DEMO_VIDEO_ID}?autoplay=1&controls=0&disablekb=1&fs=0&rel=0`;

/**
 * Minimal Hero button that opens a clean YouTube demo deck modal.
 */
export function ViewDemoButton() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => setOpen(true)}
        className="group h-11 w-full rounded-sm border-border bg-card px-5 text-sm font-semibold text-foreground hover:bg-muted sm:w-auto"
      >
        <Play className="mr-2 h-3.5 w-3.5 text-emerald-700 transition-transform group-hover:translate-x-0.5 dark:text-emerald-400" />
        <span>View Demo</span>
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="tinat-demo-modal-title"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-3 sm:p-6"
          >
            <div
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-4xl overflow-hidden rounded-md border border-border bg-card shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                <h2
                  id="tinat-demo-modal-title"
                  className="text-sm font-medium text-foreground"
                >
                  Tinat Demo
                </h2>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close demo video"
                  className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="relative aspect-video w-full bg-black">
                <iframe
                  src={DEMO_EMBED_URL}
                  title="Tinat Platform Demo"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>

              <div className="flex items-center justify-between border-t border-border px-4 py-2 text-xs text-muted-foreground">
                <span>Press Esc to close</span>
                <a
                  href={DEMO_WATCH_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-foreground/80 hover:text-foreground hover:underline"
                >
                  YouTube
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
