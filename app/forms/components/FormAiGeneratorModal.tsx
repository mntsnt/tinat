"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Sparkles,
  BookOpen,
  Search,
  Loader2,
  X,
  Check,
  Plus,
  Replace,
  Wand2,
} from "lucide-react";
import { Button } from "@/app/components/ui/Button";
import { Badge } from "@/app/components/ui/Badge";
import type {
  FormAiLiteratureItem,
  GeneratedFormPayload,
  GeneratedFormQuestion,
} from "@/lib/forms/aiGenerator";

interface FormAiGeneratorModalProps {
  disabled?: boolean;
  hasExistingQuestions: boolean;
  onApply: (payload: {
    mode: "replace" | "append";
    title: string;
    description: string;
    questions: GeneratedFormQuestion[];
  }) => void;
}

const PROMPT_EXAMPLES = [
  "Outpatient clinic satisfaction and waiting time survey",
  "Community sleep quality, caffeine intake, and stress questionnaire",
  "Post-workshop medical training feedback & confidence scale",
  "Maternal nutrition and antenatal follow-up adherence form",
];

const SOURCE_OPTIONS = [
  { id: "all", label: "All Sources" },
  { id: "pubmed", label: "PubMed" },
  { id: "scholarxiv", label: "ScholarXIV" },
  { id: "clinicaltrials", label: "ClinicalTrials.gov" },
] as const;

export function FormAiGeneratorModal({
  disabled = false,
  hasExistingQuestions,
  onApply,
}: FormAiGeneratorModalProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"prompt" | "literature">("prompt");

  // Prompt settings
  const [prompt, setPrompt] = useState("");
  const [questionCount, setQuestionCount] = useState(8);
  const [language, setLanguage] = useState("English");
  const [modelId, setModelId] = useState("gemini");

  // Literature search & saved papers
  const [litSubTab, setLitSubTab] = useState<"search" | "saved">("search");
  const [litQuery, setLitQuery] = useState("");
  const [litSource, setLitSource] = useState<"all" | "pubmed" | "scholarxiv" | "clinicaltrials">("all");
  const [litResults, setLitResults] = useState<FormAiLiteratureItem[]>([]);
  const [savedPapers, setSavedPapers] = useState<FormAiLiteratureItem[]>([]);
  const [litLoading, setLitLoading] = useState(false);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [selectedLiterature, setSelectedLiterature] = useState<FormAiLiteratureItem[]>([]);

  // Generation & preview state
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<GeneratedFormPayload | null>(null);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(() => new Set());

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || tab !== "literature" || litSubTab !== "saved" || savedLoaded) return;
    let active = true;
    setLitLoading(true);
    fetch("/api/forms/ai-generate?saved=true")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setSavedPapers(Array.isArray(data.papers) ? data.papers : []);
        setSavedLoaded(true);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLitLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, tab, litSubTab, savedLoaded]);

  async function handleSearchLiterature(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (litQuery.trim().length < 2) {
      setError("Enter at least 2 characters to search literature.");
      return;
    }
    setLitLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/forms/ai-generate?q=${encodeURIComponent(litQuery.trim())}&source=${encodeURIComponent(litSource)}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Literature search failed.");
      setLitResults(Array.isArray(data.papers) ? data.papers : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to search literature.");
    } finally {
      setLitLoading(false);
    }
  }

  function paperKey(p: FormAiLiteratureItem): string {
    return `${p.id || p.title}`;
  }

  function togglePaperSelection(paper: FormAiLiteratureItem) {
    const key = paperKey(paper);
    setSelectedLiterature((prev) => {
      const exists = prev.some((item) => paperKey(item) === key);
      if (exists) return prev.filter((item) => paperKey(item) !== key);
      if (prev.length >= 6) return prev;
      return [...prev, paper];
    });
  }

  async function handleGenerate() {
    setError(null);
    if (tab === "prompt" && prompt.trim().length < 5) {
      setError("Describe your form idea in at least 5 characters.");
      return;
    }
    if (tab === "literature" && selectedLiterature.length === 0) {
      setError("Select at least 1 paper or trial from literature.");
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch("/api/forms/ai-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: tab,
          prompt: prompt.trim(),
          literature: tab === "literature" ? selectedLiterature : [],
          questionCount,
          language,
          modelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to generate questions.");
      setGenerated(data);
      setSelectedIndices(
        new Set((data.questions || []).map((_: unknown, idx: number) => idx))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed.");
    } finally {
      setGenerating(false);
    }
  }

  function handleApplyQuestions(mode: "replace" | "append") {
    if (!generated) return;
    const chosen = generated.questions.filter((_, idx) => selectedIndices.has(idx));
    if (chosen.length === 0) {
      setError("Select at least one generated question to insert.");
      return;
    }
    onApply({
      mode,
      title: generated.title,
      description: generated.description,
      questions: chosen,
    });
    setOpen(false);
  }

  const displayedLiterature = litSubTab === "saved" ? savedPapers : litResults;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="gap-1.5 text-xs border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>Generate with AI</span>
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="form-ai-gen-title"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-lg border border-border bg-card shadow-xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h2 id="form-ai-gen-title" className="text-sm font-semibold text-foreground">
                      AI Form Question Generator
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      Draft structured questions from an idea prompt or selected literature, then edit freely.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close AI generator"
                  className="rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                {error && (
                  <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive font-medium">
                    {error}
                  </div>
                )}

                {!generated ? (
                  <>
                    {/* Mode Tabs */}
                    <div className="flex items-center gap-2 border-b border-border pb-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setTab("prompt");
                          setError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          tab === "prompt"
                            ? "bg-emerald-600 text-white"
                            : "bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        From Idea / Prompt
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTab("literature");
                          setError(null);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                          tab === "literature"
                            ? "bg-emerald-600 text-white"
                            : "bg-muted text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        From Selected Literature
                        {selectedLiterature.length > 0 && (
                          <Badge variant="secondary" className="ml-1 text-[10px] px-1.5 py-0">
                            {selectedLiterature.length}
                          </Badge>
                        )}
                      </button>
                    </div>

                    {tab === "prompt" ? (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="form-ai-prompt"
                            className="mb-1.5 block text-xs font-semibold text-foreground"
                          >
                            What should this form collect?
                          </label>
                          <textarea
                            id="form-ai-prompt"
                            rows={4}
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="e.g., A short follow-up questionnaire for hypertension clinic patients measuring medication adherence, side effects, blood pressure check frequency, and barriers to refill."
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            Starter ideas:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {PROMPT_EXAMPLES.map((ex) => (
                              <button
                                key={ex}
                                type="button"
                                onClick={() => setPrompt(ex)}
                                className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-foreground hover:bg-muted transition-colors"
                              >
                                {ex}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {/* Selected chips */}
                        {selectedLiterature.length > 0 && (
                          <div className="rounded-md border border-emerald-500/25 bg-emerald-500/5 p-2.5 space-y-1.5">
                            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              Selected Literature ({selectedLiterature.length}/6)
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {selectedLiterature.map((paper) => (
                                <span
                                  key={paperKey(paper)}
                                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] max-w-full"
                                >
                                  <span className="truncate max-w-[240px] font-medium">
                                    {paper.title}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => togglePaperSelection(paper)}
                                    className="text-muted-foreground hover:text-destructive"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Literature sub-tabs */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1 rounded-md border border-border bg-muted/30 p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setLitSubTab("search")}
                              className={`rounded-sm px-2.5 py-1 font-medium ${
                                litSubTab === "search"
                                  ? "bg-background text-foreground shadow-2xs"
                                  : "text-muted-foreground"
                              }`}
                            >
                              Search Papers &amp; Trials
                            </button>
                            <button
                              type="button"
                              onClick={() => setLitSubTab("saved")}
                              className={`rounded-sm px-2.5 py-1 font-medium ${
                                litSubTab === "saved"
                                  ? "bg-background text-foreground shadow-2xs"
                                  : "text-muted-foreground"
                              }`}
                            >
                              My Saved Library
                            </button>
                          </div>

                          {litSubTab === "search" && (
                            <select
                              aria-label="Literature source"
                              value={litSource}
                              onChange={(e) =>
                                setLitSource(
                                  e.target.value as "all" | "pubmed" | "scholarxiv" | "clinicaltrials"
                                )
                              }
                              className="h-8 rounded-md border border-border bg-background px-2 text-xs"
                            >
                              {SOURCE_OPTIONS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>

                        {litSubTab === "search" && (
                          <form onSubmit={handleSearchLiterature} className="flex gap-2">
                            <div className="relative flex-1">
                              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                              <input
                                type="text"
                                value={litQuery}
                                onChange={(e) => setLitQuery(e.target.value)}
                                placeholder="Search PubMed, ScholarXIV, or ClinicalTrials.gov (e.g., diabetes adherence)..."
                                className="h-8.5 w-full rounded-md border border-border bg-background pl-8 pr-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                              />
                            </div>
                            <Button
                              type="submit"
                              size="sm"
                              disabled={litLoading}
                              className="h-8.5 px-3 text-xs"
                            >
                              {litLoading ? "Searching..." : "Search"}
                            </Button>
                          </form>
                        )}

                        <div className="max-h-56 overflow-y-auto rounded-md border border-border divide-y divide-border bg-background">
                          {litLoading ? (
                            <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                              <Loader2 className="h-4 w-4 animate-spin" />
                              <span>Loading literature...</span>
                            </div>
                          ) : displayedLiterature.length === 0 ? (
                            <div className="py-8 text-center text-xs text-muted-foreground px-4">
                              {litSubTab === "saved"
                                ? "No saved references in your project library yet. Use Search above to pick any paper or trial."
                                : "Search a topic above to select papers or clinical trials as source material."}
                            </div>
                          ) : (
                            displayedLiterature.map((paper) => {
                              const isSelected = selectedLiterature.some(
                                (item) => paperKey(item) === paperKey(paper)
                              );
                              return (
                                <button
                                  key={paperKey(paper)}
                                  type="button"
                                  onClick={() => togglePaperSelection(paper)}
                                  className={`w-full text-left p-3 transition-colors flex items-start gap-2.5 ${
                                    isSelected
                                      ? "bg-emerald-500/10 hover:bg-emerald-500/15"
                                      : "hover:bg-muted/30"
                                  }`}
                                >
                                  <div
                                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                      isSelected
                                        ? "border-emerald-600 bg-emerald-600 text-white"
                                        : "border-input bg-background"
                                    }`}
                                  >
                                    {isSelected && <Check className="h-3 w-3" />}
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {paper.source && (
                                        <Badge variant="outline" className="text-[10px] py-0">
                                          {paper.source}
                                        </Badge>
                                      )}
                                      {paper.year && (
                                        <span className="text-[10px] text-muted-foreground">
                                          {paper.year}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-xs font-semibold text-foreground line-clamp-2">
                                      {paper.title}
                                    </div>
                                    {paper.abstract && (
                                      <div className="text-[11px] text-muted-foreground line-clamp-2">
                                        {paper.abstract}
                                      </div>
                                    )}
                                  </div>
                                </button>
                              );
                            })
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="lit-focus-prompt"
                            className="mb-1 block text-xs font-medium text-muted-foreground"
                          >
                            Optional focus instructions for these papers
                          </label>
                          <input
                            id="lit-focus-prompt"
                            type="text"
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder="e.g., Focus on baseline demographics and patient-reported outcomes"
                            className="h-8.5 w-full rounded-md border border-border bg-background px-3 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>
                      </div>
                    )}

                    {/* Generation Options Row */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2 border-t border-border">
                      <label className="text-xs space-y-1">
                        <span className="font-medium text-muted-foreground block">
                          Number of questions
                        </span>
                        <select
                          value={questionCount}
                          onChange={(e) => setQuestionCount(Number(e.target.value))}
                          className="h-8.5 w-full rounded-md border border-border bg-background px-2.5 text-xs"
                        >
                          {[5, 8, 10, 12, 15, 20].map((n) => (
                            <option key={n} value={n}>
                              {n} questions
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs space-y-1">
                        <span className="font-medium text-muted-foreground block">Language</span>
                        <select
                          value={language}
                          onChange={(e) => setLanguage(e.target.value)}
                          className="h-8.5 w-full rounded-md border border-border bg-background px-2.5 text-xs"
                        >
                          {["English", "Amharic", "Afaan Oromo", "Tigrinya", "Somali"].map((lang) => (
                            <option key={lang} value={lang}>
                              {lang}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs space-y-1">
                        <span className="font-medium text-muted-foreground block">AI Model</span>
                        <select
                          value={modelId}
                          onChange={(e) => setModelId(e.target.value)}
                          className="h-8.5 w-full rounded-md border border-border bg-background px-2.5 text-xs"
                        >
                          <option value="gemini">Google Gemini Flash</option>
                          <option value="groq-llama-3.3-70b">Llama 3.3 70B (Groq)</option>
                        </select>
                      </label>
                    </div>
                  </>
                ) : (
                  /* Generated Preview Step */
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-emerald-500/25 bg-emerald-500/5 p-3.5">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          Generated Draft ({selectedIndices.size} / {generated.questions.length} selected)
                        </div>
                        <div className="text-sm font-bold text-foreground">{generated.title}</div>
                        {generated.description && (
                          <div className="text-xs text-muted-foreground">
                            {generated.description}
                          </div>
                        )}
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="text-xs shrink-0"
                        onClick={() => setGenerated(null)}
                      >
                        Back &amp; Edit Prompt
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {generated.questions.map((q, idx) => {
                        const checked = selectedIndices.has(idx);
                        return (
                          <div
                            key={`${idx}-${q.text}`}
                            onClick={() => {
                              setSelectedIndices((prev) => {
                                const next = new Set(prev);
                                if (next.has(idx)) next.delete(idx);
                                else next.add(idx);
                                return next;
                              });
                            }}
                            className={`cursor-pointer rounded-md border p-3 transition-colors ${
                              checked
                                ? "border-emerald-500/40 bg-emerald-500/5"
                                : "border-border bg-background opacity-60"
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {}}
                                className="mt-0.5 h-4 w-4 rounded border-input text-emerald-600"
                              />
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-muted-foreground">
                                    Q{idx + 1}
                                  </span>
                                  <Badge variant="outline" className="font-mono text-[10px]">
                                    {q.type.replace(/_/g, " ")}
                                  </Badge>
                                  {q.required && (
                                    <Badge variant="secondary" className="text-[10px]">
                                      Required
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-sm font-medium text-foreground">{q.text}</div>
                                {q.options.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-1">
                                    {q.options.map((opt, optIdx) => (
                                      <span
                                        key={optIdx}
                                        className="rounded-sm border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
                                      >
                                        {opt}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {q.type === "LINEAR_SCALE" && (
                                  <div className="text-[11px] text-muted-foreground pt-0.5">
                                    Scale {q.scaleMin ?? 1} ({q.scaleMinLabel || "Low"}) to{" "}
                                    {q.scaleMax ?? 5} ({q.scaleMaxLabel || "High"})
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOpen(false)}
                  className="text-xs"
                >
                  Cancel
                </Button>

                {!generated ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={generating}
                    onClick={handleGenerate}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Generating questions...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Generate {questionCount} Questions</span>
                      </>
                    )}
                  </Button>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {hasExistingQuestions && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleApplyQuestions("append")}
                        className="text-xs gap-1.5"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Append Selected ({selectedIndices.size})</span>
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleApplyQuestions("replace")}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                    >
                      <Replace className="h-3.5 w-3.5" />
                      <span>
                        {hasExistingQuestions ? "Replace & Use Questions" : "Insert Questions"}
                      </span>
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
