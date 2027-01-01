"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Trophy,
  XCircle,
} from "lucide-react";
import { TinatLogo } from "@/app/components/ui/TinatLogo";
import { formatElapsedMs } from "@/lib/games/constants";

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

interface FeedbackSnapshot {
  question: QuestionView;
  isCorrect: boolean;
  correctIndex: number;
  selectedIndex: number;
  explanation: string;
  pointsEarned: number;
  penaltyMs: number;
  isLastQuestion: boolean;
  waitMs: number;
}

const OPTION_ACCENTS = [
  "hover:border-emerald-500/60 hover:bg-emerald-500/5",
  "hover:border-sky-500/60 hover:bg-sky-500/5",
  "hover:border-amber-500/60 hover:bg-amber-500/5",
  "hover:border-cyan-500/60 hover:bg-cyan-500/5",
] as const;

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

  // Frozen snapshot of the just-answered question so background polling NEVER
  // bleeds highlights onto the next question's choices!
  const [feedback, setFeedback] = useState<FeedbackSnapshot | null>(null);
  const [cooldownLeftMs, setCooldownLeftMs] = useState(0);

  // Delight state
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [reviewFilter, setReviewFilter] = useState<"all" | "missed">("all");
  const [hasBeenInRoom, setHasBeenInRoom] = useState(false);

  const prevRoomStatusRef = useRef<"LOBBY" | "LIVE" | "FINISHED" | null>(null);
  const questionShownAtRef = useRef<number>(Date.now());
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTimedIndexRef = useRef<number | null>(null);
  const tokenRef = useRef<string>("");

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setToken(saved);
    } catch {
      // ignore storage errors
    }
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, [storageKey]);

  const fetchState = useCallback(
    async (activeToken: string) => {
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

        // Detect host kick if player was previously joined with this token.
        if (activeToken && !data.me && hasBeenInRoom) {
          try {
            localStorage.removeItem(storageKey);
          } catch {
            // ignore
          }
          setToken("");
          setHasBeenInRoom(false);
          setFeedback(null);
          setError("You were removed from the lobby by the host.");
        } else {
          if (data.me) setHasBeenInRoom(true);
          setError("");
        }

        // Trigger crisp 3-2-1 countdown when host starts the race from lobby.
        const prevStatus = prevRoomStatusRef.current;
        if (prevStatus === "LOBBY" && data.room.status === "LIVE" && data.me && !data.me.isFinished) {
          setCountdown(3);
        }
        prevRoomStatusRef.current = data.room.status;

        setState(data);
      } catch {
        // ignore transient network blip
      }
    },
    [code, hasBeenInRoom, storageKey]
  );

  useEffect(() => {
    void fetchState(token);
    const id = setInterval(() => void fetchState(token), 1500);
    return () => clearInterval(id);
  }, [fetchState, token]);

  // Countdown tick (3 -> 2 -> 1 -> null)
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      questionShownAtRef.current = Date.now();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 700);
    return () => clearTimeout(t);
  }, [countdown]);

  // Start response timer once per unique question index (never reset by polling).
  const serverQuestionIndex = state?.me?.currentQuestion?.index ?? null;
  useEffect(() => {
    if (
      !feedback &&
      countdown === null &&
      serverQuestionIndex !== null &&
      lastTimedIndexRef.current !== serverQuestionIndex
    ) {
      lastTimedIndexRef.current = serverQuestionIndex;
      questionShownAtRef.current = Date.now();
    }
  }, [feedback, countdown, serverQuestionIndex]);

  // Smooth countdown readout on wrong answers
  useEffect(() => {
    if (!feedback || cooldownLeftMs <= 0) return;
    const t = setTimeout(() => {
      setCooldownLeftMs((prev) => Math.max(0, prev - 200));
    }, 200);
    return () => clearTimeout(t);
  }, [feedback, cooldownLeftMs]);

  const advanceFromFeedback = useCallback(() => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
    setFeedback(null);
    setCooldownLeftMs(0);
    questionShownAtRef.current = Date.now();
    void fetchState(tokenRef.current);
  }, [fetchState]);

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
      setHasBeenInRoom(true);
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

  const handleAnswer = useCallback(
    async (selectedIndex: number) => {
      const q = state?.me?.currentQuestion;
      if (!q || !token || submitting || feedback || countdown !== null) return;
      setSubmitting(true);
      const responseMs = Math.max(100, Date.now() - questionShownAtRef.current);
      const frozenQuestion: QuestionView = {
        index: q.index,
        prompt: q.prompt,
        options: [...q.options] as [string, string, string, string],
      };

      try {
        const res = await fetch(`/api/games/${encodeURIComponent(code)}/answer`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientToken: token,
            questionIndex: frozenQuestion.index,
            selectedIndex,
            responseMs,
          }),
        });
        const data = (await res.json()) as {
          isCorrect: boolean;
          correctIndex: number;
          explanation: string;
          pointsEarned: number;
          penaltyMs: number;
          isFinished: boolean;
          error?: string;
        };
        if (!res.ok) {
          setError(data.error || "Could not submit answer.");
          await fetchState(token);
          return;
        }

        // Update streak cleanly
        if (data.isCorrect) {
          setStreak((prev) => {
            const next = prev + 1;
            setBestStreak((best) => Math.max(best, next));
            return next;
          });
        } else {
          setStreak(0);
        }

        const waitMs = data.isCorrect
          ? 1600
          : Math.max(2200, Math.min(data.penaltyMs || 2800, 3200));

        setFeedback({
          question: frozenQuestion,
          isCorrect: data.isCorrect,
          correctIndex: data.correctIndex,
          selectedIndex,
          explanation: data.explanation,
          pointsEarned: data.pointsEarned,
          penaltyMs: data.penaltyMs,
          isLastQuestion: data.isFinished,
          waitMs,
        });
        setCooldownLeftMs(data.isCorrect ? 0 : waitMs);

        // Immediately refresh leaderboard/score in background while card stays frozen
        void fetchState(token);

        if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
        feedbackTimerRef.current = setTimeout(() => {
          advanceFromFeedback();
        }, waitMs);
      } catch {
        setError("Network error while submitting answer.");
      } finally {
        setSubmitting(false);
      }
    },
    [advanceFromFeedback, code, countdown, feedback, fetchState, state?.me?.currentQuestion, submitting, token]
  );

  // Desktop keyboard shortcuts: 1-4 / A-D to answer, Enter/Space to advance when correct
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (feedback) {
        if (
          (event.key === "Enter" || event.key === " ") &&
          (feedback.isCorrect || cooldownLeftMs <= 0)
        ) {
          event.preventDefault();
          advanceFromFeedback();
        }
        return;
      }
      if (countdown !== null || submitting || !state?.me?.currentQuestion) return;
      const key = event.key.toLowerCase();
      const map: Record<string, number> = {
        "1": 0,
        a: 0,
        "2": 1,
        b: 1,
        "3": 2,
        c: 2,
        "4": 3,
        d: 3,
      };
      if (key in map) {
        event.preventDefault();
        void handleAnswer(map[key]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [advanceFromFeedback, cooldownLeftMs, countdown, feedback, handleAnswer, state?.me?.currentQuestion, submitting]);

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

  // CRITICAL: While feedback is displayed, keep showing the exact frozen question
  // snapshot that was answered so polling never highlights the next question!
  const displayQuestion = feedback ? feedback.question : me?.currentQuestion ?? null;
  const activeFeedback =
    feedback && displayQuestion && feedback.question.index === displayQuestion.index
      ? feedback
      : null;

  const isInRaceView = Boolean(
    me &&
      (activeFeedback || (room.status === "LIVE" && !me.isFinished && displayQuestion))
  );
  const isInFinishedView = Boolean(
    me && !activeFeedback && (me.isFinished || room.status === "FINISHED")
  );

  const accuracyPct =
    me && room.questionCount > 0
      ? Math.round((me.correctCount / room.questionCount) * 100)
      : 0;
  const filteredReview = (me?.review ?? []).filter((item) =>
    reviewFilter === "missed" ? !item.isCorrect : true
  );
  const missedCount = (me?.review ?? []).filter((item) => !item.isCorrect).length;

  return (
    <main className="flex min-h-[100dvh] flex-col bg-background">
      {/* Compact Header */}
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <TinatLogo size={22} variant="color" className="shrink-0" />
          <span className="truncate text-sm font-semibold text-foreground">
            {room.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {me && streak >= 2 && isInRaceView && (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Flame className="h-3 w-3" />
              {streak}
            </span>
          )}
          <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
            {room.code}
          </span>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center p-4 sm:p-6">
        {error && (
          <div className="mb-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* STEP 1: NO-LOGIN NICKNAME JOIN */}
        {!me && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 rounded-xl border border-border bg-card p-6 sm:p-8"
          >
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
          </motion.div>
        )}

        {/* STEP 2: WAITING LOBBY */}
        {me && room.status === "LOBBY" && countdown === null && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-5 rounded-xl border border-border bg-card p-8 text-center"
          >
            <div
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-xl font-bold text-white shadow-sm"
              style={{ backgroundColor: me.color }}
            >
              {me.nickname.slice(0, 2).toUpperCase()}
            </div>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-foreground">
                You&apos;re in, {me.nickname}!
              </h1>
              <p className="text-sm text-muted-foreground">
                Keep this screen open — the race begins when the host hits Start.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 px-4 py-1.5 text-xs font-medium text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
              <span>
                {leaderboard.length} {leaderboard.length === 1 ? "player" : "players"} ready
              </span>
            </div>
          </motion.div>
        )}

        {/* COUNTDOWN OVERLAY (3 - 2 - 1 - GO!) */}
        {me && countdown !== null && (
          <motion.div
            key={countdown}
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 1.2, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-16 text-center"
          >
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">
              Get ready
            </p>
            <p className="font-mono text-6xl font-bold text-foreground">
              {countdown > 0 ? countdown : "GO!"}
            </p>
          </motion.div>
        )}

        {/* STEP 3: LIVE RACE */}
        {countdown === null && isInRaceView && me && displayQuestion && (
          <div className="space-y-4">
            {/* Progress, Live Rank & Score */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                <span>
                  Question {displayQuestion.index + 1} of {room.questionCount}
                </span>
                <div className="flex items-center gap-2">
                  <span className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-foreground">
                    #{me.rank} of {leaderboard.length}
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {me.score} pts
                  </span>
                </div>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      ((displayQuestion.index + (activeFeedback ? 1 : 0)) /
                        Math.max(1, room.questionCount)) *
                        100
                    )}%`,
                  }}
                />
              </div>
            </div>

            {/* Animated Question Card */}
            <AnimatePresence mode="wait">
              <motion.div
                key={displayQuestion.index}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="rounded-xl border border-border bg-card p-5 sm:p-6"
              >
                <h2 className="text-lg font-semibold leading-snug text-foreground">
                  {displayQuestion.prompt}
                </h2>

                <div className="mt-5 space-y-2.5">
                  {displayQuestion.options.map((opt, idx) => {
                    const isPicked = activeFeedback?.selectedIndex === idx;
                    const isRight = activeFeedback?.correctIndex === idx;

                    let style = `border-border bg-background text-foreground ${OPTION_ACCENTS[idx]}`;
                    if (activeFeedback) {
                      if (isRight) {
                        style =
                          "border-emerald-600 bg-emerald-500/15 text-emerald-900 dark:text-emerald-200";
                      } else if (isPicked && !activeFeedback.isCorrect) {
                        style =
                          "border-rose-500 bg-rose-500/15 text-rose-900 dark:text-rose-200";
                      } else {
                        style = "border-border bg-background text-muted-foreground opacity-55";
                      }
                    }

                    return (
                      <button
                        key={`${displayQuestion.index}-${idx}`}
                        type="button"
                        disabled={submitting || Boolean(activeFeedback)}
                        onClick={() => void handleAnswer(idx)}
                        className={`flex min-h-12 w-full items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-all active:scale-[0.99] ${style}`}
                      >
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-current/25 font-mono text-xs">
                          {String.fromCharCode(65 + idx)}
                        </span>
                        <span className="flex-1">{opt}</span>
                        {activeFeedback && isRight && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        )}
                        {activeFeedback && isPicked && !activeFeedback.isCorrect && (
                          <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Answer Feedback Banner */}
                {activeFeedback && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`mt-4 overflow-hidden rounded-lg border ${
                      activeFeedback.isCorrect
                        ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                        : "border-rose-500/35 bg-rose-500/10 text-rose-900 dark:text-rose-200"
                    }`}
                  >
                    <div className="px-3.5 py-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold">
                          {activeFeedback.isCorrect
                            ? `Correct! +${activeFeedback.pointsEarned} pts${
                                streak >= 2 ? ` · ${streak} in a row` : ""
                              }`
                            : `Not quite · +${Math.round(
                                activeFeedback.penaltyMs / 1000
                              )}s penalty`}
                        </p>
                        {activeFeedback.isCorrect || cooldownLeftMs <= 0 ? (
                          <button
                            type="button"
                            onClick={advanceFromFeedback}
                            className="inline-flex h-7 items-center gap-1 rounded-md bg-background/80 px-2.5 text-xs font-semibold text-foreground hover:bg-background"
                          >
                            <span>
                              {activeFeedback.isLastQuestion ? "See results" : "Next"}
                            </span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono text-xs font-medium">
                            <Clock className="h-3 w-3" />
                            {(cooldownLeftMs / 1000).toFixed(1)}s
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed opacity-90">
                        {activeFeedback.explanation}
                      </p>
                    </div>
                    {/* Auto-advance shrinking bar */}
                    <div className="h-1 w-full bg-current/15">
                      <motion.div
                        initial={{ width: "100%" }}
                        animate={{ width: "0%" }}
                        transition={{
                          duration: activeFeedback.waitMs / 1000,
                          ease: "linear",
                        }}
                        className={`h-full ${
                          activeFeedback.isCorrect ? "bg-emerald-600" : "bg-rose-500"
                        }`}
                      />
                    </div>
                  </motion.div>
                )}

                {!activeFeedback && (
                  <p className="mt-4 hidden text-center text-xs text-muted-foreground sm:block">
                    Tip: press A–D or 1–4 to answer fast
                  </p>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* STEP 4: FINISHED / RESULTS */}
        {isInFinishedView && me && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            <div
              className={`rounded-xl border p-6 text-center ${
                me.rank <= 3
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-border bg-card"
              }`}
            >
              <motion.div
                initial={{ scale: 0.6, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 260, damping: 16 }}
              >
                <Trophy
                  className={`mx-auto mb-2 h-9 w-9 ${
                    me.rank === 1
                      ? "text-amber-500"
                      : me.rank === 2
                        ? "text-muted-foreground"
                        : me.rank === 3
                          ? "text-amber-700"
                          : "text-emerald-600"
                  }`}
                />
              </motion.div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Rank #{me.rank} of {leaderboard.length}
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-foreground">
                {me.rank === 1
                  ? "First place!"
                  : me.rank <= 3
                    ? "Podium finish!"
                    : me.isFinished
                      ? "Race complete!"
                      : "Game ended"}
              </h1>

              {/* Compact Stats Strip */}
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-border/70 bg-background/60 p-3">
                <div>
                  <p className="font-mono text-base font-semibold text-foreground">
                    {accuracyPct}%
                  </p>
                  <p className="text-xs text-muted-foreground">Accuracy</p>
                </div>
                <div>
                  <p className="font-mono text-base font-semibold text-foreground">
                    {formatElapsedMs(me.effectiveTimeMs)}
                  </p>
                  <p className="text-xs text-muted-foreground">Time</p>
                </div>
                <div>
                  <p className="font-mono text-base font-semibold text-foreground">
                    {bestStreak > 0 ? bestStreak : me.correctCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {bestStreak > 0 ? "Best streak" : "Correct"}
                  </p>
                </div>
              </div>
            </div>

            {/* Live Leaderboard */}
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="flex items-center justify-between border-b border-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Leaderboard</span>
                <span>{leaderboard.length} players</span>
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
                      <span className="text-foreground">
                        {p.nickname}
                        {p.id === me.id ? " (you)" : ""}
                      </span>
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

            {/* Explanations Review with All / Missed toggle */}
            {me.review && me.review.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">Answer review</h2>
                  {missedCount > 0 && (
                    <div className="flex items-center gap-1 rounded-md border border-border bg-card p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setReviewFilter("all")}
                        className={`rounded px-2 py-1 font-medium transition-colors ${
                          reviewFilter === "all"
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        All ({me.review.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviewFilter("missed")}
                        className={`rounded px-2 py-1 font-medium transition-colors ${
                          reviewFilter === "missed"
                            ? "bg-muted text-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Missed ({missedCount})
                      </button>
                    </div>
                  )}
                </div>

                {filteredReview.map((item) => (
                  <div
                    key={item.index}
                    className="rounded-lg border border-border bg-card p-3.5 text-sm"
                  >
                    <div className="flex items-start gap-2.5">
                      {item.isCorrect ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      )}
                      <div className="space-y-1">
                        <p className="font-medium text-foreground">{item.prompt}</p>
                        {!item.isCorrect && item.selectedIndex !== null && (
                          <p className="text-xs text-rose-600 dark:text-rose-400">
                            You picked: {item.options[item.selectedIndex]}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Answer:{" "}
                          <span className="font-medium text-foreground">
                            {item.options[item.correctIndex]}
                          </span>{" "}
                          — {item.explanation}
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
          </motion.div>
        )}
      </div>
    </main>
  );
}
