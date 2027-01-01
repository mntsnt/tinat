"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Loader2,
  Play,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { formatElapsedMs } from "@/lib/games/constants";

interface RoomPayload {
  code: string;
  title: string;
  description: string | null;
  packSlug: string;
  status: "LOBBY" | "LIVE" | "FINISHED";
  questionCount: number;
  wrongPenaltyMs: number;
  startedAt: string | null;
  finishedAt: string | null;
  joinUrl: string;
}

interface LeaderboardEntry {
  id: string;
  nickname: string;
  color: string;
  rank: number;
  currentIndex: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  penaltyMs: number;
  finishedAt: string | null;
  effectiveTimeMs: number | null;
}

interface GameStateResponse {
  room: RoomPayload;
  isHost: boolean;
  leaderboard: LeaderboardEntry[];
  error?: string;
}

export default function HostGameRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  const [state, setState] = useState<GameStateResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [acting, setActing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as GameStateResponse;
      if (!res.ok) {
        setError(data.error || "Could not load game room.");
        return;
      }
      setState(data);
      setError("");
    } catch {
      // keep existing state across transient drops
    }
  }, [code]);

  useEffect(() => {
    void fetchState();
    const id = setInterval(() => void fetchState(), 1500);
    return () => clearInterval(id);
  }, [fetchState]);

  useEffect(() => {
    if (state?.room.status !== "LIVE") return;
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [state?.room.status]);

  useEffect(() => {
    const url = state?.room.joinUrl;
    if (!url) return;
    void QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: "#09090b", light: "#ffffff" },
    }).then(setQrDataUrl);
  }, [state?.room.joinUrl]);

  async function handleControl(action: "start" | "finish" | "kick", playerId?: string) {
    setActing(true);
    try {
      const res = await fetch(`/api/games/${encodeURIComponent(code)}/control`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, playerId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Action failed.");
        return;
      }
      await fetchState();
    } finally {
      setActing(false);
    }
  }

  function handleCopyLink() {
    if (!state?.room.joinUrl) return;
    navigator.clipboard.writeText(state.room.joinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!state && !error) {
    return (
      <div className="flex flex-1 items-center justify-center p-12 text-sm text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" />
        <span>Loading game room…</span>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mx-auto max-w-lg space-y-4 p-8 text-center">
        <p className="text-sm text-destructive">{error || "Room not found."}</p>
        <Link
          href="/researcher/games"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Live Games</span>
        </Link>
      </div>
    );
  }

  const { room, leaderboard, isHost } = state;
  const elapsedMs =
    room.startedAt && room.status === "LIVE"
      ? Math.max(0, nowMs - new Date(room.startedAt).getTime())
      : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6 md:p-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/researcher/games"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Live Games</span>
          </Link>
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {room.title}
          </h1>
          <p className="text-xs text-muted-foreground">
            {room.questionCount} questions · Wrong answer adds{" "}
            {Math.round(room.wrongPenaltyMs / 1000)}s penalty
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {room.status === "LIVE" && (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 font-mono text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {formatElapsedMs(elapsedMs)}
            </span>
          )}
          {isHost && room.status === "LIVE" && (
            <button
              type="button"
              disabled={acting}
              onClick={() => void handleControl("finish")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
            >
              <Flag className="h-4 w-4" />
              <span>End Game</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/25 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* LOBBY PHASE */}
      {room.status === "LOBBY" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
          {/* QR + Join Code Card */}
          <div className="flex flex-col items-center space-y-4 rounded-xl border border-border bg-card p-6 text-center">
            {qrDataUrl ? (
              <div className="rounded-xl border border-border bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt={`QR code to join game ${room.code}`}
                  className="h-56 w-56"
                />
              </div>
            ) : (
              <div className="flex h-60 w-60 items-center justify-center rounded-xl border border-border bg-muted/40">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            )}

            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Join code
              </p>
              <p className="font-mono text-4xl font-bold tracking-[0.18em] text-foreground">
                {room.code}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
              )}
              <span className="truncate">{copied ? "Copied link" : room.joinUrl}</span>
            </button>

            <p className="text-xs text-muted-foreground">
              Scan with any phone camera — no Tinat sign-in required.
            </p>
          </div>

          {/* Players Waiting */}
          <div className="flex flex-col justify-between rounded-xl border border-border bg-card p-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                  <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Players ready ({leaderboard.length})</span>
                </h2>
                <span className="text-xs text-muted-foreground">
                  Updating live
                </span>
              </div>

              {leaderboard.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  <p>Waiting for participants to scan the QR code and enter a nickname…</p>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {leaderboard.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/40 py-1.5 pl-2 pr-2.5 text-sm font-medium text-foreground"
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span>{p.nickname}</span>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => void handleControl("kick", p.id)}
                          aria-label={`Remove ${p.nickname}`}
                          className="rounded-full p-0.5 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {isHost && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  You can start even with 1 player to test.
                </span>
                <button
                  type="button"
                  disabled={acting || leaderboard.length === 0}
                  onClick={() => void handleControl("start")}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-45"
                >
                  {acting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                  <span>Start Race</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIVE RACE PHASE */}
      {room.status === "LIVE" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Live race</h2>
            <span className="text-xs text-muted-foreground">
              {leaderboard.filter((p) => p.finishedAt).length} / {leaderboard.length} finished
            </span>
          </div>

          <div className="space-y-3.5">
            {leaderboard.map((p) => {
              const pct =
                room.questionCount > 0
                  ? Math.min(100, Math.round((p.currentIndex / room.questionCount) * 100))
                  : 0;
              return (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-6 font-mono text-xs font-semibold text-muted-foreground">
                        #{p.rank}
                      </span>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate font-medium text-foreground">
                        {p.nickname}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 font-mono text-xs text-muted-foreground">
                      <span>
                        {p.correctCount}/{p.currentIndex} right
                      </span>
                      {p.finishedAt ? (
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatElapsedMs(p.effectiveTimeMs)}
                        </span>
                      ) : (
                        <span>
                          Q{Math.min(p.currentIndex + 1, room.questionCount)}/{room.questionCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(pct, p.currentIndex > 0 ? 6 : 2)}%`,
                        backgroundColor: p.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FINISHED / PODIUM PHASE */}
      {room.status === "FINISHED" && (
        <div className="space-y-6">
          {leaderboard.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {leaderboard.slice(0, 3).map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-5 text-center ${
                    idx === 0
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-border bg-card"
                  }`}
                >
                  <Trophy
                    className={`h-6 w-6 ${
                      idx === 0
                        ? "text-amber-500"
                        : idx === 1
                          ? "text-muted-foreground"
                          : "text-amber-700/80"
                    }`}
                  />
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    #{p.rank}
                  </span>
                  <p className="text-base font-semibold text-foreground">{p.nickname}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {p.correctCount}/{room.questionCount} correct ·{" "}
                    {formatElapsedMs(p.effectiveTimeMs)}
                  </p>
                  <p className="font-mono text-sm font-semibold text-foreground">
                    {p.score} pts
                  </p>
                </div>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
              Final Leaderboard
            </div>
            <div className="divide-y divide-border">
              {leaderboard.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 font-mono text-xs font-semibold text-muted-foreground">
                      #{p.rank}
                    </span>
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="font-medium text-foreground">{p.nickname}</span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs text-muted-foreground">
                    <span>
                      {p.correctCount}/{room.questionCount}
                    </span>
                    <span>{formatElapsedMs(p.effectiveTimeMs)}</span>
                    <span className="font-semibold text-foreground">{p.score} pts</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-center">
            <Link
              href="/researcher/games"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-600 px-5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <span>Host Another Game</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
