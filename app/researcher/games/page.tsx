"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Gamepad2,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Stethoscope,
  BarChart3,
  ShieldCheck,
  Globe,
  FlaskConical,
  Users,
  X,
} from "lucide-react";
import { BUILT_IN_GAME_PACKS, type GamePack } from "@/lib/games/packs";
import { SUPPORTED_GAME_LANGUAGES, type SupportedGameLanguage } from "@/lib/games/core";

interface RecentRoom {
  id: string;
  code: string;
  title: string;
  packSlug: string;
  status: "LOBBY" | "LIVE" | "FINISHED";
  questionCount: number;
  playerCount: number;
  createdAt: string;
}

const CATEGORY_ICON: Record<GamePack["category"], typeof FlaskConical> = {
  Research: FlaskConical,
  Biostatistics: BarChart3,
  Ethics: ShieldCheck,
  Clinical: Stethoscope,
  "Public Health": Globe,
};

const STATUS_LABEL: Record<RecentRoom["status"], string> = {
  LOBBY: "In lobby",
  LIVE: "Live",
  FINISHED: "Finished",
};

const STATUS_DOT: Record<RecentRoom["status"], string> = {
  LOBBY: "bg-amber-500",
  LIVE: "bg-emerald-500",
  FINISHED: "bg-muted-foreground/60",
};

export default function ResearcherGamesPage() {
  const router = useRouter();
  const [rooms, setRooms] = useState<RecentRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [startingSlug, setStartingSlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  // AI Custom Game modal state
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiCount, setAiCount] = useState(8);
  const [aiLanguage, setAiLanguage] = useState<SupportedGameLanguage>("English");
  const [generatingAi, setGeneratingAi] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/games");
        if (!res.ok) return;
        const data = (await res.json()) as { rooms?: RecentRoom[] };
        setRooms(data.rooms ?? []);
      } catch {
        // silent initial load
      } finally {
        setLoadingRooms(false);
      }
    })();
  }, []);

  async function handleHostPack(packSlug: string) {
    setError("");
    setStartingSlug(packSlug);
    try {
      const res = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packSlug }),
      });
      const data = (await res.json()) as { room?: { code: string }; error?: string };
      if (!res.ok || !data.room?.code) {
        throw new Error(data.error || "Could not create game room.");
      }
      router.push(`/researcher/games/${data.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start game.");
      setStartingSlug(null);
    }
  }

  async function handleGenerateAndHost(e: React.FormEvent) {
    e.preventDefault();
    if (aiTopic.trim().length < 3) return;
    setError("");
    setGeneratingAi(true);
    try {
      const genRes = await fetch("/api/games/ai-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          questionCount: aiCount,
          language: aiLanguage,
        }),
      });
      const genData = (await genRes.json()) as {
        title?: string;
        questions?: unknown;
        error?: string;
      };
      if (!genRes.ok || !genData.questions) {
        throw new Error(genData.error || "Could not generate quiz questions.");
      }

      const createRes = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packSlug: "custom",
          title: genData.title || aiTopic.trim(),
          description: `Custom ${aiLanguage} quiz generated for ${aiTopic.trim()}.`,
          questions: genData.questions,
        }),
      });
      const createData = (await createRes.json()) as {
        room?: { code: string };
        error?: string;
      };
      if (!createRes.ok || !createData.room?.code) {
        throw new Error(createData.error || "Could not create game room.");
      }
      router.push(`/researcher/games/${createData.room.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate custom game.");
      setGeneratingAi(false);
    }
  }

  const categories = ["All", "Research", "Biostatistics", "Ethics", "Clinical", "Public Health"];
  const visiblePacks =
    categoryFilter === "All"
      ? BUILT_IN_GAME_PACKS
      : BUILT_IN_GAME_PACKS.filter((p) => p.category === categoryFilter);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 p-4 sm:p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Gamepad2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Tinat Live Games</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Host a live research or medical quiz
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Launch a room with a scannable QR code and short link. Participants join with just a nickname — no account needed — and race to finish first.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            setShowAiModal(true);
          }}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span>Generate Custom Quiz</span>
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`h-8 rounded-full border px-3 text-xs font-medium transition-colors ${
              categoryFilter === cat
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Curated Packs Grid */}
      <section className="space-y-3">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visiblePacks.map((pack) => {
            const Icon = CATEGORY_ICON[pack.category];
            const isStarting = startingSlug === pack.slug;
            return (
              <article
                key={pack.slug}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition-colors hover:border-foreground/20"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" />
                      <span>{pack.category}</span>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {pack.questions.length} Qs
                    </span>
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold tracking-tight text-foreground">
                      {pack.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {pack.description}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={startingSlug !== null}
                  onClick={() => void handleHostPack(pack.slug)}
                  className="mt-5 inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-border bg-background text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                >
                  {isStarting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>{isStarting ? "Opening lobby…" : "Host Game"}</span>
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* Recent Rooms */}
      <section className="space-y-3 pt-2">
        <h2 className="text-base font-semibold tracking-tight text-foreground">
          Recent rooms
        </h2>
        {loadingRooms ? (
          <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-6 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Loading rooms…</span>
          </div>
        ) : rooms.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No live games yet. Pick a research or medical quiz above to create a room and share the QR code.
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {rooms.map((room) => (
              <div
                key={room.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      {room.code}
                    </span>
                    <span aria-hidden="true" className="text-muted-foreground">·</span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[room.status]}`} />
                      {STATUS_LABEL[room.status]}
                    </span>
                    <span aria-hidden="true" className="text-muted-foreground">·</span>
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="h-3 w-3" />
                      {room.playerCount}
                    </span>
                  </div>
                  <p className="truncate text-sm font-medium text-foreground">
                    {room.title}
                  </p>
                </div>

                <Link
                  href={`/researcher/games/${room.code}`}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  <span>{room.status === "FINISHED" ? "View results" : "Open room"}</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* AI Custom Quiz Modal */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Generate Custom Quiz</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  Enter any research, public health, or medical topic.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !generatingAi && setShowAiModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleGenerateAndHost(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="game-ai-topic" className="text-xs font-medium text-foreground">
                  Topic
                </label>
                <input
                  id="game-ai-topic"
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="e.g., Cardiology ECG basics, Pediatric dehydration, Regression"
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="game-ai-count" className="text-xs font-medium text-foreground">
                    Questions
                  </label>
                  <select
                    id="game-ai-count"
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-emerald-600"
                  >
                    <option value={6}>6 questions</option>
                    <option value={8}>8 questions</option>
                    <option value={10}>10 questions</option>
                    <option value={12}>12 questions</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="game-ai-lang" className="text-xs font-medium text-foreground">
                    Language
                  </label>
                  <select
                    id="game-ai-lang"
                    value={aiLanguage}
                    onChange={(e) => setAiLanguage(e.target.value as SupportedGameLanguage)}
                    className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-emerald-600"
                  >
                    {SUPPORTED_GAME_LANGUAGES.map((lang) => (
                      <option key={lang} value={lang}>
                        {lang}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                AI-generated clinical or translated quizzes should be reviewed before teaching.
              </p>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={generatingAi}
                  onClick={() => setShowAiModal(false)}
                  className="h-9 rounded-lg border border-border px-3.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingAi || aiTopic.trim().length < 3}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {generatingAi && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{generatingAi ? "Generating…" : "Create Room"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
