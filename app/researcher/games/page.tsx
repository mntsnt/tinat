"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FileText,
  FlaskConical,
  Gamepad2,
  Globe,
  Loader2,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  BUILT_IN_GAME_PACKS,
  type GamePack,
  type GameQuestion,
} from "@/lib/games/packs";
import {
  GAME_DIFFICULTIES,
  MAX_SOURCE_CONTENT_CHARS,
  MAX_SOURCE_FILE_BYTES,
  MIN_SOURCE_CONTENT_CHARS,
  SUPPORTED_GAME_LANGUAGES,
  type GameDifficulty,
  type SupportedGameLanguage,
} from "@/lib/games/constants";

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

interface GeneratedDraft {
  title: string;
  questions: GameQuestion[];
  groundedInContent: boolean;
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

const DIFFICULTY_LABEL: Record<GameDifficulty, string> = {
  intro: "Intro",
  mixed: "Mixed",
  challenging: "Challenging",
};

export default function ResearcherGamesPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [rooms, setRooms] = useState<RecentRoom[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [startingSlug, setStartingSlug] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");

  // AI Custom Game modal state
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiMode, setAiMode] = useState<"topic" | "content">("content");
  const [aiTopic, setAiTopic] = useState("");
  const [aiContent, setAiContent] = useState("");
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [aiCount, setAiCount] = useState(8);
  const [aiDifficulty, setAiDifficulty] = useState<GameDifficulty>("mixed");
  const [aiLanguage, setAiLanguage] = useState<SupportedGameLanguage>("English");
  const [modalError, setModalError] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);
  const [hostingDraft, setHostingDraft] = useState(false);
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);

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

  function resetAiModal() {
    setModalError("");
    setDraft(null);
    setGeneratingAi(false);
    setHostingDraft(false);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setModalError("");

    const lowerName = file.name.toLowerCase();
    const isTextFile =
      file.type.startsWith("text/") ||
      lowerName.endsWith(".txt") ||
      lowerName.endsWith(".md") ||
      lowerName.endsWith(".csv");

    if (isTextFile) {
      const text = await file.text();
      if (!text.trim()) {
        setModalError("That text file appears to be empty.");
        return;
      }
      setAiContent(text.slice(0, MAX_SOURCE_CONTENT_CHARS));
      setAiFile(null);
      return;
    }

    const allowedBinary =
      file.type === "application/pdf" ||
      file.type === "image/png" ||
      file.type === "image/jpeg" ||
      file.type === "image/webp";

    if (!allowedBinary) {
      setModalError("Supported files: PDF, PNG, JPG, WebP, TXT, MD, or CSV.");
      return;
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      setModalError("File must be 4 MB or smaller.");
      return;
    }
    setAiFile(file);
  }

  async function handleGenerateDraft(e: React.FormEvent) {
    e.preventDefault();
    setModalError("");

    if (aiMode === "topic" && aiTopic.trim().length < 3) {
      setModalError("Enter a topic of at least 3 characters.");
      return;
    }
    if (
      aiMode === "content" &&
      !aiFile &&
      aiContent.trim().length < MIN_SOURCE_CONTENT_CHARS
    ) {
      setModalError(
        `Paste at least ${MIN_SOURCE_CONTENT_CHARS} characters of content, or upload a file.`
      );
      return;
    }

    setGeneratingAi(true);
    try {
      let genRes: Response;
      if (aiMode === "content" && aiFile) {
        const formData = new FormData();
        formData.append("file", aiFile);
        formData.append("topic", aiTopic.trim());
        formData.append("sourceContent", aiContent.trim());
        formData.append("questionCount", String(aiCount));
        formData.append("difficulty", aiDifficulty);
        formData.append("language", aiLanguage);
        genRes = await fetch("/api/games/ai-generate", {
          method: "POST",
          body: formData,
        });
      } else {
        genRes = await fetch("/api/games/ai-generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: aiTopic.trim(),
            sourceContent: aiMode === "content" ? aiContent.trim() : "",
            questionCount: aiCount,
            difficulty: aiDifficulty,
            language: aiLanguage,
          }),
        });
      }

      const genData = (await genRes.json()) as {
        title?: string;
        questions?: GameQuestion[];
        groundedInContent?: boolean;
        error?: string;
      };
      if (!genRes.ok || !genData.questions || genData.questions.length === 0) {
        throw new Error(genData.error || "Could not generate quiz questions.");
      }

      setDraft({
        title: genData.title || aiTopic.trim() || "Custom Quiz",
        questions: genData.questions,
        groundedInContent: Boolean(genData.groundedInContent),
      });
    } catch (err) {
      setModalError(
        err instanceof Error ? err.message : "Failed to generate custom quiz."
      );
    } finally {
      setGeneratingAi(false);
    }
  }

  async function handleLaunchDraft() {
    if (!draft || draft.questions.length < 3) return;
    setModalError("");
    setHostingDraft(true);
    try {
      const createRes = await fetch("/api/games", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packSlug: "custom",
          title: draft.title.trim() || "Custom Quiz",
          description: draft.groundedInContent
            ? `Custom ${aiLanguage} quiz generated from uploaded/pasted content.`
            : `Custom ${aiLanguage} quiz generated for ${draft.title.trim()}.`,
          questions: draft.questions,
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
      setModalError(err instanceof Error ? err.message : "Could not launch game room.");
      setHostingDraft(false);
    }
  }

  function handleRemoveDraftQuestion(index: number) {
    if (!draft || draft.questions.length <= 3) return;
    setDraft({
      ...draft,
      questions: draft.questions.filter((_, i) => i !== index),
    });
  }

  const categories = [
    "All",
    "Research",
    "Biostatistics",
    "Ethics",
    "Clinical",
    "Public Health",
  ];
  const visiblePacks =
    categoryFilter === "All"
      ? BUILT_IN_GAME_PACKS
      : BUILT_IN_GAME_PACKS.filter((p) => p.category === categoryFilter);

  const canSubmitGenerate =
    aiMode === "topic"
      ? aiTopic.trim().length >= 3
      : Boolean(aiFile) || aiContent.trim().length >= MIN_SOURCE_CONTENT_CHARS;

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
            Launch a built-in pack or generate questions straight from your lecture notes, abstracts, or PDFs. Participants scan a QR code and join with just a nickname.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError("");
            resetAiModal();
            setShowAiModal(true);
          }}
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          <span>Generate with AI</span>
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
            No live games yet. Pick a pack above or paste content to generate a custom quiz.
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

      {/* AI Quiz Generator Modal (Topic OR Content/File + Preview) */}
      {showAiModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
            {/* Modal Header */}
            <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border px-6 py-4">
              <div className="space-y-0.5">
                <h2 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{draft ? "Review generated quiz" : "Generate quiz with AI"}</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  {draft
                    ? "Check accuracy and remove any unwanted questions before launching."
                    : "Paste lecture notes, upload a PDF/image/text file, or enter a topic."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!generatingAi && !hostingDraft) setShowAiModal(false);
                }}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalError && (
              <div className="mx-6 mt-4 rounded-lg border border-destructive/25 bg-destructive/10 px-3.5 py-2 text-xs text-destructive">
                {modalError}
              </div>
            )}

            {/* STEP 1: Input Form */}
            {!draft ? (
              <form
                onSubmit={(e) => void handleGenerateDraft(e)}
                className="flex flex-1 flex-col gap-4 overflow-y-auto p-6"
              >
                {/* Mode Toggle */}
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAiMode("content");
                      setModalError("");
                    }}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      aiMode === "content"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    From content / file
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAiMode("topic");
                      setModalError("");
                    }}
                    className={`h-8 rounded-md text-xs font-medium transition-colors ${
                      aiMode === "topic"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    By topic
                  </button>
                </div>

                {aiMode === "content" ? (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="game-ai-content"
                          className="text-xs font-medium text-foreground"
                        >
                          Source content
                        </label>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-muted"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Upload file</span>
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept=".txt,.md,.csv,.pdf,.png,.jpg,.jpeg,.webp"
                          onChange={(e) => void handleFileSelect(e)}
                          className="sr-only"
                        />
                      </div>

                      {aiFile && (
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-foreground">
                          <span className="flex min-w-0 items-center gap-2">
                            <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate font-medium">{aiFile.name}</span>
                            <span className="shrink-0 text-muted-foreground">
                              {(aiFile.size / 1024).toFixed(0)} KB
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setAiFile(null)}
                            aria-label="Remove attached file"
                            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      <textarea
                        id="game-ai-content"
                        rows={6}
                        maxLength={MAX_SOURCE_CONTENT_CHARS}
                        value={aiContent}
                        onChange={(e) => setAiContent(e.target.value)}
                        placeholder={
                          aiFile
                            ? "Optional extra notes to pair with your uploaded file…"
                            : "Paste lecture notes, a study abstract, clinical guidelines, or protocol text here…"
                        }
                        className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none focus:border-emerald-600"
                      />
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>PDF, image (≤4 MB), TXT, MD, or CSV supported</span>
                        <span className="font-mono">
                          {aiContent.length.toLocaleString()} /{" "}
                          {MAX_SOURCE_CONTENT_CHARS.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="game-ai-focus"
                        className="text-xs font-medium text-foreground"
                      >
                        Focus or quiz title (optional)
                      </label>
                      <input
                        id="game-ai-focus"
                        type="text"
                        maxLength={160}
                        value={aiTopic}
                        onChange={(e) => setAiTopic(e.target.value)}
                        placeholder="e.g., Focus on diagnostic criteria and red flags"
                        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="game-ai-topic"
                      className="text-xs font-medium text-foreground"
                    >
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
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="game-ai-count"
                      className="text-xs font-medium text-foreground"
                    >
                      Questions
                    </label>
                    <select
                      id="game-ai-count"
                      value={aiCount}
                      onChange={(e) => setAiCount(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus:border-emerald-600"
                    >
                      <option value={6}>6 Qs</option>
                      <option value={8}>8 Qs</option>
                      <option value={10}>10 Qs</option>
                      <option value={12}>12 Qs</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="game-ai-difficulty"
                      className="text-xs font-medium text-foreground"
                    >
                      Difficulty
                    </label>
                    <select
                      id="game-ai-difficulty"
                      value={aiDifficulty}
                      onChange={(e) =>
                        setAiDifficulty(e.target.value as GameDifficulty)
                      }
                      className="h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus:border-emerald-600"
                    >
                      {GAME_DIFFICULTIES.map((d) => (
                        <option key={d} value={d}>
                          {DIFFICULTY_LABEL[d]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="game-ai-lang"
                      className="text-xs font-medium text-foreground"
                    >
                      Language
                    </label>
                    <select
                      id="game-ai-lang"
                      value={aiLanguage}
                      onChange={(e) =>
                        setAiLanguage(e.target.value as SupportedGameLanguage)
                      }
                      className="h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm text-foreground outline-none focus:border-emerald-600"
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
                  Review AI-generated medical or translated questions in the next step before hosting.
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
                    disabled={generatingAi || !canSubmitGenerate}
                    className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {generatingAi && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{generatingAi ? "Generating…" : "Generate Quiz"}</span>
                  </button>
                </div>
              </form>
            ) : (
              /* STEP 2: Review & Edit Generated Questions Before Hosting */
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex-1 space-y-4 overflow-y-auto p-6">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="draft-quiz-title"
                      className="text-xs font-medium text-foreground"
                    >
                      Quiz title
                    </label>
                    <input
                      id="draft-quiz-title"
                      type="text"
                      maxLength={80}
                      value={draft.title}
                      onChange={(e) =>
                        setDraft({ ...draft, title: e.target.value })
                      }
                      className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-medium text-foreground outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="space-y-2.5">
                    {draft.questions.map((q, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-border bg-muted/25 p-3.5 text-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-medium text-foreground">
                            <span className="mr-1.5 font-mono text-xs text-muted-foreground">
                              {idx + 1}.
                            </span>
                            {q.prompt}
                          </p>
                          <button
                            type="button"
                            disabled={draft.questions.length <= 3}
                            onClick={() => handleRemoveDraftQuestion(idx)}
                            title={
                              draft.questions.length <= 3
                                ? "At least 3 questions required"
                                : "Remove question"
                            }
                            aria-label={`Remove question ${idx + 1}`}
                            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-2 inline-flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            {q.options[q.correctIndex]}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {q.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-6 py-3.5">
                  <button
                    type="button"
                    disabled={hostingDraft}
                    onClick={() => {
                      setDraft(null);
                      setModalError("");
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Back</span>
                  </button>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-muted-foreground">
                      {draft.questions.length} Qs
                    </span>
                    <button
                      type="button"
                      disabled={hostingDraft || draft.questions.length < 3}
                      onClick={() => void handleLaunchDraft()}
                      className="inline-flex h-9 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {hostingDraft ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                      <span>{hostingDraft ? "Creating room…" : "Launch Room"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
