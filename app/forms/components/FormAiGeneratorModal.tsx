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
  entityLabel?: "form" | "study";
  buttonLabel?: string;
  initialLiterature?: FormAiLiteratureItem[];
  onApply: (payload: {
    mode: "replace" | "append";
    title: string;
    description: string;
    questions: GeneratedFormQuestion[];
  }) => void;
}

const FORM_PROMPT_EXAMPLES = [
  "Event registration form with name, contact info, session choice, and dietary needs",
  "Workshop feedback form with ratings, highlights, and improvement suggestions",
  "Volunteer signup and availability intake form",
  "Customer satisfaction and service quality feedback form",
];

const STUDY_PROMPT_EXAMPLES = [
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
  entityLabel = "form",
  buttonLabel = "Generate with AI",
  initialLiterature,
  onApply,
}: FormAiGeneratorModalProps) {
  const isStudy = entityLabel === "study";
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"prompt" | "literature">("prompt");
  const activeTab = isStudy ? tab : "prompt";

  // Prompt settings
  const [prompt, setPrompt] = useState("");
  const [questionCount, setQuestionCount] = useState(8);
  const [language, setLanguage] = useState("English");
  const [bilingual, setBilingual] = useState(true);
  const [modelId, setModelId] = useState("gemini");
  const [insertMode, setInsertMode] = useState<"replace" | "append">(
    hasExistingQuestions ? "append" : "replace"
  );

  // Literature search & saved papers
  const [litSubTab, setLitSubTab] = useState<"search" | "saved">("search");
  const [litQuery, setLitQuery] = useState("");
  const [litSource, setLitSource] = useState<"all" | "pubmed" | "scholarxiv" | "clinicaltrials">("all");
  const [litResults, setLitResults] = useState<FormAiLiteratureItem[]>([]);
  const [savedPapers, setSavedPapers] = useState<FormAiLiteratureItem[]>([]);
  const [litLoading, setLitLoading] = useState(false);
  const [savedLoaded, setSavedLoaded] = useState(false);
  const [selectedLiterature, setSelectedLiterature] = useState<FormAiLiteratureItem[]>(
    () => initialLiterature?.slice(0, 6) ?? []
  );

  // Generation state
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setInsertMode(hasExistingQuestions ? "append" : "replace");
      if (initialLiterature && initialLiterature.length > 0 && selectedLiterature.length === 0) {
        setSelectedLiterature(initialLiterature.slice(0, 6));
      }
    }
  }, [open, hasExistingQuestions, initialLiterature, selectedLiterature.length]);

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
    if (!open || !isStudy || activeTab !== "literature" || litSubTab !== "saved" || savedLoaded) return;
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
  }, [open, isStudy, activeTab, litSubTab, savedLoaded]);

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
    if (activeTab === "prompt" && prompt.trim().length < 5) {
      setError(`Describe your ${entityLabel} idea in at least 5 characters.`);
      return;
    }
    if (isStudy && activeTab === "literature" && selectedLiterature.length === 0) {
      setError("Select at least 1 paper or trial from literature.");
      return;
    }

    setGenerating(true);
    try {
      const res = await fetch("/api/forms/ai-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: entityLabel,
          mode: activeTab,
          prompt: prompt.trim(),
          literature: isStudy && activeTab === "literature" ? selectedLiterature : [],
          questionCount,
          language,
          bilingual: language !== "English" && bilingual,
          modelId,
        }),
      });
      const data = (await res.json()) as Partial<GeneratedFormPayload> & { error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to generate questions.");

      const questions = Array.isArray(data.questions) ? data.questions : [];
      if (questions.length === 0) {
        throw new Error("AI did not return any usable questions. Try rephrasing your prompt.");
      }

      // Immediately insert real, editable questions directly into the builder space
      onApply({
        mode: hasExistingQuestions ? insertMode : "replace",
        title: typeof data.title === "string" ? data.title : "",
        description: typeof data.description === "string" ? data.description : "",
        questions,
      });
      setPrompt("");
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed.");
    } finally {
      setGenerating(false);
    }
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
        <span>{buttonLabel}</span>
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
                      {entityLabel === "study" ? "AI Study Question Generator" : "AI Form Question Generator"}
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                      Generated questions are inserted directly into your {entityLabel} so you can edit, reorder, or delete any item.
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

                {/* Generation form (auto-inserts directly into builder) */}
                <>
                    {/* Mode Tabs (literature grounding is for research studies only) */}
                    {isStudy && (
                      <div className="flex items-center gap-2 border-b border-border pb-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTab("prompt");
                            setError(null);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                            activeTab === "prompt"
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
                            activeTab === "literature"
                              ? "bg-emerald-600 text-white"
                              : "bg-muted text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          From Selected Literature
                          {selectedLiterature.length > 0 && (
                            <Badge variant="secondary" className="ml-1 text-[11px] px-1.5 py-0">
                              {selectedLiterature.length}
                            </Badge>
                          )}
                        </button>
                      </div>
                    )}

                    {activeTab === "prompt" ? (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="form-ai-prompt"
                            className="mb-1.5 block text-xs font-semibold text-foreground"
                          >
                            {isStudy
                              ? "What should this study questionnaire collect?"
                              : "Describe the form you want to create"}
                          </label>
                          <textarea
                            id="form-ai-prompt"
                            rows={4}
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            placeholder={
                              isStudy
                                ? "e.g., A short follow-up questionnaire for hypertension clinic patients measuring medication adherence, side effects, blood pressure check frequency, and barriers to refill."
                                : "e.g., An event registration form asking for full name, email, organization, preferred session track, meal preference, and any special accommodations."
                            }
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            Starter ideas:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {(isStudy ? STUDY_PROMPT_EXAMPLES : FORM_PROMPT_EXAMPLES).map((ex) => (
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
                                        <Badge variant="outline" className="text-[11px] py-0">
                                          {paper.source}
                                        </Badge>
                                      )}
                                      {paper.year && (
                                        <span className="text-[11px] text-muted-foreground">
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
                          {["English", "Amharic", "Afaan Oromo", "Tigrinya", "Somali", "Sidaamu Afoo"].map((lang) => (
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

                    {language !== "English" && (
                      <div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs">
                        <p className="leading-relaxed text-amber-900 dark:text-amber-200">
                          <strong>Please recheck AI draft:</strong> Generated {language} questions may contain phrasing or dialect errors. Verify every item and option label with a fluent speaker before sharing{isStudy ? " (forward–backward translation is recommended for IRB studies)" : ""}.
                        </p>
                        <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-foreground">
                          <input
                            type="checkbox"
                            checked={bilingual}
                            onChange={(e) => setBilingual(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                          />
                          <span>Include English alongside {language} (bilingual for easier review)</span>
                        </label>
                      </div>
                    )}

                    {hasExistingQuestions && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-2 text-xs">
                        <span className="text-muted-foreground">
                          When questions are created:
                        </span>
                        <div className="flex items-center gap-1 rounded-md border border-border bg-background p-0.5">
                          <button
                            type="button"
                            onClick={() => setInsertMode("append")}
                            className={`rounded-sm px-2.5 py-1 font-medium transition-colors ${
                              insertMode === "append"
                                ? "bg-emerald-600 text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Add below existing
                          </button>
                          <button
                            type="button"
                            onClick={() => setInsertMode("replace")}
                            className={`rounded-sm px-2.5 py-1 font-medium transition-colors ${
                              insertMode === "replace"
                                ? "bg-emerald-600 text-white"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            Replace existing
                          </button>
                        </div>
                      </div>
                    )}
                </>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-muted/20 px-5 py-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setOpen(false)}
                  disabled={generating}
                  className="text-xs"
                >
                  Cancel
                </Button>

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
                      <span>Creating &amp; inserting questions...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Generate &amp; Insert {questionCount} Questions</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
