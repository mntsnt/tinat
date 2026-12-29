"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, Copy, ExternalLink } from "lucide-react";
import {
  SCHOLARXIV_EXPLORE_URL,
  generateApaCitation,
  type LiteraturePaper,
  type LiteratureSource,
} from "@/lib/scholarxiv";

interface DailyStudyPayload {
  dateKey: string;
  topic: string;
  searchQuery: string;
  paper: LiteraturePaper;
}

function getSourceLabel(source: LiteratureSource): string {
  switch (source) {
    case "clinicaltrials":
      return "ClinicalTrials.gov";
    case "pubmed":
      return "PubMed";
    case "scholarxiv":
      return "ScholarXiv";
  }
}

function formatDateLabel(dateKey: string): string {
  const parsed = new Date(`${dateKey}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateKey;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatPaperYear(paper: LiteraturePaper): string | null {
  if (paper.year) return String(paper.year);
  if (!paper.publishedAt) return null;
  const d = new Date(paper.publishedAt);
  return Number.isNaN(d.getTime()) ? null : String(d.getUTCFullYear());
}

export function DailyStudyCard({ className = "mt-8" }: { className?: string } = {}) {
  const [study, setStudy] = useState<DailyStudyPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/literature/daily")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.study?.paper) {
          setStudy(data.study as DailyStudyPayload);
        }
      })
      .catch(() => {
        // Keep silent if upstream literature APIs are unreachable
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <section aria-label="Daily study" className={className}>
        <div className="mb-3 flex items-center justify-between">
          <div className="h-4 w-28 animate-pulse rounded bg-muted" />
          <div className="h-3.5 w-24 animate-pulse rounded bg-muted" />
        </div>
        <div className="rounded-md border border-border bg-card p-5">
          <div className="flex gap-2">
            <div className="h-5 w-28 animate-pulse rounded bg-muted" />
            <div className="h-5 w-20 animate-pulse rounded bg-muted" />
          </div>
          <div className="mt-3 h-5 w-3/4 animate-pulse rounded bg-muted" />
          <div className="mt-2 h-3.5 w-full animate-pulse rounded bg-muted" />
          <div className="mt-1.5 h-3.5 w-2/3 animate-pulse rounded bg-muted" />
        </div>
      </section>
    );
  }

  if (!study) return null;

  const { paper } = study;
  const year = formatPaperYear(paper);
  const authorLine =
    paper.authorsOrSponsor ||
    (paper.authors.length > 0
      ? paper.authors.slice(0, 3).join(", ") + (paper.authors.length > 3 ? " et al." : "")
      : null);

  function handleCopyCitation() {
    try {
      void navigator.clipboard.writeText(generateApaCitation(paper));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <section aria-label="Daily study" className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-semibold text-foreground">Daily study</h2>
          <span className="text-xs text-muted-foreground">
            {formatDateLabel(study.dateKey)}
          </span>
        </div>
        <Link
          href={`/researcher/literature?q=${encodeURIComponent(study.searchQuery)}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition hover:text-foreground"
        >
          Explore literature <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <article className="rounded-md border border-border bg-card p-5 transition-colors hover:border-primary/40">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {study.topic}
          </span>
          <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {getSourceLabel(paper.source)}
          </span>
          {year && (
            <span className="text-[11px] text-muted-foreground">{year}</span>
          )}
        </div>

        <h3 className="mt-3 text-base font-semibold leading-snug text-foreground">
          <a
            href={paper.paperUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-emerald-700 dark:hover:text-emerald-300"
          >
            {paper.title}
          </a>
        </h3>

        {authorLine && (
          <p className="mt-1 text-xs text-muted-foreground line-clamp-1">
            {authorLine}
            {paper.journal ? ` · ${paper.journal}` : ""}
          </p>
        )}

        {paper.abstract && (
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground line-clamp-3">
            {paper.abstract}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <a
            href={paper.paperUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted"
          >
            Read study <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
          </a>

          <button
            type="button"
            onClick={handleCopyCitation}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Copied APA
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy APA
              </>
            )}
          </button>

          {paper.source === "scholarxiv" && (
            <a
              href={SCHOLARXIV_EXPLORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-emerald-700 transition hover:underline dark:text-emerald-400"
            >
              More on ScholarXiv <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </article>
    </section>
  );
}
