"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Lightbulb,
} from "lucide-react";
import type { DailyAcademyNote } from "@/lib/dailyAcademyNote";

function formatShortDate(dateKey: string): string {
  const parsed = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

interface DailyResearchNoteCardProps {
  note: DailyAcademyNote;
  className?: string;
}

export function DailyResearchNoteCard({
  note,
  className = "",
}: DailyResearchNoteCardProps) {
  const [copied, setCopied] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  async function handleCopy() {
    const shareUrl =
      typeof window !== "undefined" ? `${window.location.origin}${note.href}` : `https://tinat.et${note.href}`;
    const text = `Daily Research Note (${formatShortDate(note.dateKey)}) — ${note.lessonTitle}\n\n${note.takeaway}\n\nRead more: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      document.body.removeChild(area);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const quickCheck = note.quickCheck;
  const isAnswered = selectedIndex !== null;
  const isCorrect =
    quickCheck !== null && selectedIndex !== null && selectedIndex === quickCheck.correctIndex;

  return (
    <section aria-label="Daily research note" className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Lightbulb className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold text-foreground">Daily research note</h2>
          <span className="text-xs text-muted-foreground">
            {formatShortDate(note.dateKey)}
          </span>
        </div>
        <span className="text-[11px] font-medium text-muted-foreground">
          Module {note.moduleNumber} &middot; {note.readingTimeMinutes} min
        </span>
      </div>

      <article className="rounded-md border border-border bg-card p-5 transition-colors hover:border-border/90">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            Tinat Academy
          </span>
          <span className="truncate text-[11px] text-muted-foreground">
            {note.moduleTitle}
          </span>
        </div>

        <h3 className="mt-2.5 text-sm font-semibold leading-snug text-foreground">
          {note.lessonTitle}
        </h3>

        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {note.takeaway}
        </p>

        {quickCheck && (
          <div className="mt-3.5 border-t border-border/70 pt-3">
            <button
              type="button"
              aria-expanded={checkOpen}
              onClick={() => setCheckOpen((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <span>Quick check</span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                  checkOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {checkOpen && (
              <div className="mt-2.5 space-y-2.5">
                <p className="text-xs font-medium leading-relaxed text-foreground">
                  {quickCheck.question}
                </p>
                <div className="space-y-1.5">
                  {quickCheck.options.map((option, idx) => {
                    const isPicked = selectedIndex === idx;
                    const isRightOption = idx === quickCheck.correctIndex;
                    let optionStyle =
                      "border-border bg-background/60 text-foreground hover:bg-muted";
                    if (isAnswered) {
                      if (isRightOption) {
                        optionStyle =
                          "border-emerald-600/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 font-medium";
                      } else if (isPicked) {
                        optionStyle =
                          "border-destructive/50 bg-destructive/10 text-destructive";
                      } else {
                        optionStyle =
                          "border-border/60 bg-background/40 text-muted-foreground";
                      }
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedIndex(idx)}
                        className={`w-full rounded-md border px-3 py-2 text-left text-xs transition-colors ${optionStyle}`}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
                {isAnswered && (
                  <p className="rounded-md bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                    <strong className={isCorrect ? "text-emerald-700 dark:text-emerald-300" : "text-foreground"}>
                      {isCorrect ? "Correct. " : "Not quite. "}
                    </strong>
                    {quickCheck.explanation}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/70 pt-3">
          <Link
            href={note.href}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 transition-colors hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
          >
            <span>Read lesson</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>

          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy daily research note"
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors hover:bg-muted ${
              copied
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </article>
    </section>
  );
}
