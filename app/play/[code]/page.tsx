"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Loader2,
  Trophy,
  XCircle,
  BookOpen,
} from "lucide-react";
import { TinatLogo } from "@/app/components/ui/TinatLogo";
import { formatElapsedMs } from "@/lib/games/core";

interface QuestionView {
  index: number;
  prompt: string;
  options: [string, string, string, string];
}

interface ReviewItem extends QuestionView {
  correctIndex: number;
  explanation: string;
  selectedIndex: number | null;
  isCorrect: boolean;
}

interface LeaderboardEntry {
  id: string;
  nickname: string;
  color: string;
  rank: number;
  currentIndex: number;
  correctCount: number;
  score: number;
  finishedAt: string | null;
  effectiveTimeMs: number | null;
}

interface PlayerStateResponse {
  room: {
    code: string;
    title: string;
    description: string | null;
    status: "LOBBY" | "LIVE" | "FINISHED";
    questionCount: number;
    wrongPenaltyMs: number;
    startedAt: string | null;
  };
  leaderboard: LeaderboardEntry[];
  me: {
    id: string;
    nickname: string;
    color: string;
    rank: number;
    currentIndex: number;
    correctCount: number;
    wrongCount: number;
    score: number;
    penaltyMs: number;
    isFinished: boolean;
    effectiveTimeMs: number | null;
    currentQuestion: QuestionView | null;
    review?: ReviewItem[];
  } | null;
  error?: string;
}

interface FeedbackState {
  isCorrect: boolean;
  correctIndex: number;
  selectedIndex: number;
  explanation: string;
  pointsEarned: number;
  penaltyMs: number;
}

export default function PlayGamePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const storageKey = `tinat_game_token_${code.toUpperCase()}`;

  const [token, setToken] = useState<string>("");
  const [nickname, setNickname] = useState("");
  const [joining, setJoining] = useState(false);
  const [state, setState] = useState<PlayerStateResponse | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const questionShownAtRef = useRef<number>(Date.now());

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setToken(saved);
    } catch {
      // ignore storage errors
    }
  }, [storageKey]);

  const fetchState = useCallback(async (activeToken: string) => {
    try {
      const query = activeToken ? `?token=${encodeURIComponent(activeToken)}` : "";
      const res = await fetch(`/api/games/${encodeURIComponent(code)}${query}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as PlayerStateResponse;
      if (!res.ok) {
        setError(data.error || "Could not load game.");
        return;
      }
      setState(data);
      setError("");
    } catch {
      // ignore transient network blip
    }
  }, [code]);

  useEffect(() => {
    void fetchState(token);
    const id = setInterval(() => void fetchState(token), 1500);
    return () => clearInterval(id);
  }, [fetchState, token]);

  useEffect(() => {
    if (state?.me?.currentQuestion) {
      questionShownAtRef.current = Date.now();
    }
  }, [state?.me?.currentQuestion?.index, state?.me?.currentQuestion]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = setTimeout(() => setCooldownSec((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldownSec]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (nickname.trim().length < 2) return;
    setJoining(true);
    setError("");
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(code)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname.trim(),
          clientToken: token || undefined,
        }),
      });
      const data = (await res.json()) as { clientToken?: string; error?: string };
      if (!res.ok || !data.clientToken) {
        throw new Error(data.error || "Could not join game.");
      }
      setToken(data.clientToken);
      try {
        localStorage.setItem(storageKey, data.clientToken);
      } catch {
        // ignore storage errors
      }
      await fetchState(data.clientToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join game.");
    } finally {
      setJoining(false);
    }
  }

  async function handleAnswer(selectedIndex: number) {
    const q = state?.me?.currentQuestion;
    if (!q || !token || submitting || feedback) return;
    setSubmitting(true);
    const responseMs = Math.max(100, Date.now() - questionShownAtRef.current);

    try {
      const res = await fetch(`/api/games/${encodeURIComponent(code)}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientToken: token,
          questionIndex: q.index,
          selectedIndex,
          responseMs,
        }),
      });
      const data = (await res.json()) as FeedbackState & { error?: string };
      if (!res.ok) {
        setError(data.error || "Could not submit answer.");
        await fetchState(token);
        return;
      }
      setFeedback({
        isCorrect: data.isCorrect,
        correctIndex: data.correctIndex,
        selectedIndex,
        explanation: data.explanation,
        pointsEarned: data.pointsEarned,
        penaltyMs: data.penaltyMs,
      });

      const waitMs = data.isCorrect ? 1100 : Math.max(2000, Math.min(data.penaltyMs || 2500, 3000));
      if (!data.isCorrect) setCooldownSec(Math.ceil(waitMs / 1000));
      setTimeout(() => {
        setFeedback(null);
        setCooldownSec(0);
        void fetchState(token);
      }, waitMs);
    } catch {
      setError("Network error while submitting answer.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!state && !error) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-background p-6 text-sm text-muted-foreground">
        <Loader2 className="mb-2 h-5 w-5 animate-spin text-emerald-600" />
        <span>Joining room {code.toUpperCase()}…</span>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <TinatLogo size={32} variant="color" />
        <p className="text-sm text-destructive">{error || "Game not found."}</p>
        <Link
          href="/"
          className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          Go to Tinat
        </Link>
      </main>
    );
  }

  const { room, me, leaderboard } = state;
  const activeQuestion = me?.currentQuestion ?? null;

  return (
    <main className="flex min-h-[100dvh] flex-col bg-background">
      {/* Compact Header */}
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <TinatLogo size={22} variant="color" />
          <span className="text-sm font-semibold text-foreground truncate max-w-[200px] sm:max-w-sm">
            {room.title}
          </span>
        </div>
        <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
          {room.code}
        </span>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* STEP 1: NO-LOGIN NICKNAME JOIN */}
        {!me && (
          <div className="space-y-6 rounded-xl border border-border bg-card p-6 sm:p-8">
            <div className="space-y-1.5 text-center">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Room {room.code}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {room.title}
              </h1>
              <p className="text-sm text-muted-foreground">
                {room.questionCount} questions · No sign-in required
              </p>
            </div>

            {room.status === "FINISHED" ? (
              <p className="rounded-lg border border-border bg-muted/40 p-4 text-center text-sm text-muted-foreground">
                This game has already finished.
              </p>
            ) : (
              <form onSubmit={(e) => void handleJoin(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="player-nickname" className="text-xs font-medium text-foreground">
                    Choose a nickname
                  </label>
                  <input
                    id="player-nickname"
                    type="text"
                    autoFocus
                    required
                    minLength={2}
                    maxLength={24}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g., Selam, Dr. Dawit"
                    className="h-12 w-full rounded-lg border border-input bg-background px-4 text-base text-foreground outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={joining || nickname.trim().length < 2}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 text-base font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  {joining && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Join Race</span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* STEP 2: WAITING LOBBY */}
        {me && room.status === "LOBBY" && (
          <div className="space-y-4 rounded-xl border border-border bg-card p-8 text-center">
            <div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full text-lg font-bold text-white"
              style={{ backgroundColor: me.color }}
            >
              {me.nickname.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-foreground">
                You&apos;re in, {me.nickname}!
              </h1>
              <p className="text-sm text-muted-foreground">
                Waiting for the host to start the race…
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
              <span>{leaderboard.length} players in lobby</span>
            </div>
          </div>
        )}

        {/* STEP 3: LIVE RACE */}
        {me && room.status === "LIVE" && !me.isFinished && activeQuestion && (
          <div className="space-y-5">
            {/* Progress & Score */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>
                  Question {activeQuestion.index + 1} of {room.questionCount}
                </span>
                <span className="font-mono text-foreground">{me.score} pts</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (activeQuestion.index / Math.max(1, room.questionCount)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>

            {/* Question Card */}
            <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-lg font-semibold leading-snug text-foreground">
                {activeQuestion.prompt}
              </h2>

              <div className="mt-5 space-y-2.5">
                {activeQuestion.options.map((opt, idx) => {
                  const isPicked = feedback?.selectedIndex === idx;
                  const isRight = feedback?.correctIndex === idx;
                  let style =
                    "border-border bg-background text-foreground hover:border-foreground/30 hover:bg-muted/60";
                  if (feedback) {
                    if (isRight) {
                      style =
                        "border-emerald-600 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200";
                    } else if (isPicked && !feedback.isCorrect) {
                      style =
                        "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200";
                    } else {
                      style = "border-border bg-background text-muted-foreground opacity-60";
                    }
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={submitting || Boolean(feedback)}
                      onClick={() => void handleAnswer(idx)}
                      className={`flex min-h-12 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${style}`}
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/25 font-mono text-xs">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="flex-1">{opt}</span>
                      {feedback && isRight && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      {feedback && isPicked && !feedback.isCorrect && (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                    </button>
                  );
                })}
              </div>

              {feedback && (
                <div
                  className={`mt-4 rounded-lg border px-3.5 py-2.5 text-sm ${
                    feedback.isCorrect
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                      : "border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-200"
                  }`}
                >
                  <p className="font-semibold">
                    {feedback.isCorrect
                      ? `Correct! +${feedback.pointsEarned} pts`
                      : `Not quite · +${Math.round(feedback.penaltyMs / 1000)}s penalty${
                          cooldownSec > 0 ? ` (${cooldownSec}s)` : ""
                        }`}
                  </p>
                  <p className="mt-0.5 text-xs opacity-90">{feedback.explanation}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 4: FINISHED / RESULTS */}
        {me && (me.isFinished || room.status === "FINISHED") && (
          <div className="space-y-5">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
              <Trophy className="mx-auto mb-2 h-8 w-8 text-amber-500" />
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Rank #{me.rank} of {leaderboard.length}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-foreground">
                {me.isFinished ? "Race complete!" : "Game ended"}
              </h1>
              <p className="mt-2 font-mono text-sm text-foreground">
                {me.correctCount}/{room.questionCount} correct · {me.score} pts ·{" "}
                {formatElapsedMs(me.effectiveTimeMs)}
              </p>
            </div>

            {/* Live Leaderboard */}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Leaderboard
              </div>
              <div className="divide-y divide-border">
                {leaderboard.slice(0, 10).map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                      p.id === me.id ? "bg-emerald-500/10 font-semibold" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 font-mono text-xs text-muted-foreground">
                        #{p.rank}
                      </span>
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-foreground">{p.nickname}</span>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {p.finishedAt
                        ? formatElapsedMs(p.effectiveTimeMs)
                        : `${p.currentIndex}/${room.questionCount}`}
                      {" · "}
                      {p.score} pts
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Explanations Review */}
            {me.review && me.review.length > 0 && (
              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-foreground">Answer review</h2>
                {me.review.map((item) => (
                  <div
                    key={item.index}
                    className="rounded-lg border border-border bg-card p-3.5 text-sm"
                  >
                    <div className="flex items-start gap-2">
                      {item.isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      )}
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">{item.prompt}</p>
                        <p className="text-xs text-muted-foreground">
                          Answer: <span className="font-medium text-foreground">{item.options[item.correctIndex]}</span> — {item.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl border border-border bg-card p-4 text-center">
              <p className="text-sm text-muted-foreground">
                Want to sharpen your research &amp; biostatistics skills?
              </p>
              <Link
                href="/academy"
                className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
              >
                <BookOpen className="h-4 w-4 text-emerald-600" />
                <span>Explore Tinat Academy</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
