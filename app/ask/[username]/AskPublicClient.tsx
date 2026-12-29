"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Send,
  RotateCcw,
  Lock,
  CheckCircle2,
  ArrowUpRight,
  Loader2,
  MessageSquare,
} from "lucide-react";
import { TinatLogo } from "@/app/components/ui/TinatLogo";
import { ThemeToggle } from "@/app/components/ThemeToggle";

interface PublicQuestion {
  id: string;
  questionText: string;
  answerText: string | null;
  answeredAt: string | Date | null;
}

interface AskPublicClientProps {
  profile: {
    username: string;
    displayName: string;
    bio: string | null;
    avatarUrl: string | null;
    theme: string | null;
    allowPublicAnswers: boolean;
  };
  session?: {
    id: string;
    title: string;
    slug: string;
    description: string | null;
  };
  publicQuestions: PublicQuestion[];
}

function formatAnsweredDate(value: string | Date | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AskPublicClient({
  profile,
  session,
  publicQuestions,
}: AskPublicClientProps) {
  const [questionText, setQuestionText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const charCount = questionText.length;
  const maxChars = 500;
  const remaining = maxChars - charCount;
  const canSubmit = !isSubmitting && questionText.trim().length >= 3 && charCount <= maxChars;

  async function submitQuestion() {
    if (!canSubmit) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/ask/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: profile.username,
          questionText: questionText.trim(),
          sessionSlug: session?.slug,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to send question.");
      }

      setSubmitted(true);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to send question. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitQuestion();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void submitQuestion();
    }
  }

  function handleReset() {
    setQuestionText("");
    setSubmitted(false);
    setError(null);
  }

  const initials = (profile.displayName || profile.username || "T")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="relative min-h-[100dvh] bg-background text-foreground overflow-x-hidden">
      {/* Subtle minimal ambient gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(16,185,129,0.08),transparent_65%)] dark:bg-[radial-gradient(ellipse_75%_45%_at_50%_-10%,rgba(16,185,129,0.12),transparent_65%)]"
      />

      {/* Minimal Header */}
      <header className="sticky top-0 z-20 border-b border-border/50 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 transition-opacity hover:opacity-80"
          >
            <TinatLogo size={20} variant="color" />
            <span className="text-sm font-semibold tracking-tight">
              Tinat <span className="font-medium text-muted-foreground">Ask</span>
            </span>
          </Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link
              href="/ask"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-border/80 bg-card/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span>Create link</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Centered Composer */}
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="rounded-2xl border border-border/80 bg-card/85 shadow-xs backdrop-blur-sm overflow-hidden">
          {/* Recipient Profile Block */}
          <div className="p-6 sm:p-7 pb-5 border-b border-border/50">
            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted text-sm font-semibold text-foreground">
                {profile.avatarUrl ? (
                  <Image
                    src={profile.avatarUrl}
                    alt={profile.displayName}
                    width={48}
                    height={48}
                    unoptimized
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              <div className="min-w-0 flex-1 pt-0.5">
                <h1 className="text-lg font-semibold tracking-tight text-foreground leading-snug">
                  {profile.displayName}
                </h1>
                <p className="text-xs text-muted-foreground">@{profile.username}</p>
                {profile.bio && (
                  <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
                    {profile.bio}
                  </p>
                )}
              </div>
            </div>

            {session && (
              <div className="mt-4 rounded-xl border border-border/60 bg-muted/35 px-3.5 py-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <MessageSquare className="h-3 w-3" />
                  <span>{session.title}</span>
                </div>
                {session.description && (
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {session.description}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Question Input / Sent Confirmation */}
          <div className="p-6 sm:p-7 pt-5">
            {!submitted ? (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="rounded-xl border border-input bg-background/80 transition-all focus-within:border-emerald-600/60 focus-within:ring-2 focus-within:ring-emerald-500/15">
                  <label htmlFor="ask-question" className="sr-only">
                    Your question for {profile.displayName}
                  </label>
                  <textarea
                    id="ask-question"
                    rows={5}
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={`Ask ${profile.displayName.split(" ")[0]} anything privately…`}
                    className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[15px] leading-relaxed text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
                    maxLength={maxChars}
                    disabled={isSubmitting}
                  />
                  <div className="flex items-center justify-between border-t border-border/40 px-3.5 py-2 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Anonymous · No account needed</span>
                    </span>
                    <div className="flex items-center gap-2.5">
                      <span className="hidden sm:inline font-mono text-[10px] opacity-70">
                        Ctrl+Enter
                      </span>
                      <span
                        className={`font-mono tabular-nums ${
                          remaining <= 40
                            ? "text-amber-600 dark:text-amber-400 font-semibold"
                            : ""
                        }`}
                      >
                        {charCount}/{maxChars}
                      </span>
                    </div>
                  </div>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 text-sm font-semibold text-background shadow-xs transition-all hover:opacity-90 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending…</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>Send question privately</span>
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div
                aria-live="polite"
                className="flex flex-col items-center py-6 text-center"
              >
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                  Question sent privately
                </h2>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
                  Delivered to @{profile.username}. No sender name, email, or account details are attached.
                </p>
                <button
                  type="button"
                  onClick={handleReset}
                  className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-background px-4 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Ask another question</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Subtle Privacy Footnote */}
        <p className="mt-4 text-center text-[11px] text-muted-foreground/80">
          Powered by Tinat Ask · Strictly confidential questions without sign-up
        </p>

        {/* Public Answered Questions */}
        {profile.allowPublicAnswers && publicQuestions.length > 0 && (
          <section className="mt-12 space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Public Answers
              </h2>
              <span className="font-mono text-[11px] text-muted-foreground">
                {publicQuestions.length}
              </span>
            </div>

            <div className="space-y-3">
              {publicQuestions.map((question) => {
                const dateLabel = formatAnsweredDate(question.answeredAt);
                return (
                  <article
                    key={question.id}
                    className="rounded-2xl border border-border/70 bg-card/70 p-5 shadow-2xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold leading-relaxed text-foreground">
                        {question.questionText}
                      </p>
                      {dateLabel && (
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground pt-0.5">
                          {dateLabel}
                        </span>
                      )}
                    </div>
                    {question.answerText && (
                      <div className="border-l-2 border-emerald-500/40 pl-3.5">
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {question.answerText}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
