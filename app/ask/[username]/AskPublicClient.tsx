"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Send,
  RotateCcw,
  Lock,
} from "lucide-react";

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

export function AskPublicClient({ profile, session, publicQuestions }: AskPublicClientProps) {
  const [questionText, setQuestionText] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const charCount = questionText.length;
  const maxChars = 500;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!questionText.trim() || charCount < 3 || charCount > maxChars) return;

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
      setError(err instanceof Error ? err.message : "Failed to send question. Please try again.");
    } finally {
      setIsSubmitting(false);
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
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-12 max-w-2xl items-center justify-between px-4">
          <Link href="/" className="text-sm font-semibold">Tinat Ask</Link>
          <Link href="/ask" className="text-xs text-muted-foreground hover:text-foreground">
            Create a link
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:py-12">
        <section className="mb-7">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-sm font-semibold">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight">{profile.displayName}</h1>
              <p className="mt-0.5 text-xs text-muted-foreground">@{profile.username}</p>
              {profile.bio && (
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{profile.bio}</p>
              )}
            </div>
          </div>
          {session && (
            <div className="mt-4 border-l border-border pl-3">
              <p className="text-xs font-medium">{session.title}</p>
              {session.description && (
                <p className="mt-1 text-xs text-muted-foreground">{session.description}</p>
              )}
            </div>
          )}
        </section>

        {!submitted ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="ask-question" className="sr-only">
              Your question
            </label>
            <textarea
              id="ask-question"
              rows={5}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Write a question..."
              className="w-full resize-none rounded-md border border-input bg-background p-3 text-sm leading-relaxed placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring/30"
              maxLength={maxChars}
              disabled={isSubmitting}
            />
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3" />
                No account needed
              </span>
              <span>{charCount}/{maxChars}</span>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">{error}</p>
            )}
            <button
              type="submit"
              disabled={isSubmitting || charCount < 3}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-foreground px-4 py-2.5 text-sm font-medium text-background transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting ? (
                "Sending..."
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  Send question
                </>
              )}
            </button>
          </form>
        ) : (
          <div aria-live="polite" className="border-y border-border py-4">
            <p className="text-sm font-medium">Sent privately.</p>
            <button
              type="button"
              onClick={handleReset}
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" />
              Ask another
            </button>
          </div>
        )}

        {profile.allowPublicAnswers && publicQuestions.length > 0 && (
          <section className="mt-10 border-t border-border pt-6">
            <h2 className="mb-2 text-xs font-medium text-muted-foreground">Public answers</h2>
            <div className="divide-y divide-border">
              {publicQuestions.map((question) => (
                <article key={question.id} className="space-y-2 py-4">
                  <p className="text-sm font-medium leading-relaxed">{question.questionText}</p>
                  {question.answerText && (
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                      {question.answerText}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
