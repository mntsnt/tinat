"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ClipboardList, GitBranch, Microscope } from "lucide-react";
import { parseAndSanitizeGeneratedForm } from "@/lib/forms/aiGenerator";
import { saveAiDraftForBuilder } from "@/lib/forms/draftHandoff";
import { formatSkipRuleSummary } from "@/lib/forms/skipLogic";

export function DraftQuestionsArtifact({
  title,
  rawJson,
}: {
  title: string;
  rawJson: string;
}) {
  const router = useRouter();

  const draft = useMemo(() => {
    try {
      return parseAndSanitizeGeneratedForm(rawJson, title);
    } catch {
      return null;
    }
  }, [rawJson, title]);

  if (!draft) {
    return (
      <div
        role="alert"
        className="my-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive"
      >
        Could not parse the generated question draft &ldquo;{title}&rdquo;.
      </div>
    );
  }

  const skipRuleCount = draft.questions.filter((q) => Boolean(q.showIf)).length;

  function handleOpenBuilder(target: "form" | "study") {
    if (!draft) return;
    saveAiDraftForBuilder(target, draft);
    router.push(
      target === "study"
        ? "/researcher/studies/new?fromAi=1"
        : "/forms/new?fromAi=1"
    );
  }

  return (
    <section
      aria-label={draft.title}
      className="not-prose my-4 overflow-hidden rounded-lg border border-border bg-card shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {draft.title}
            </h3>
            <span className="rounded-sm border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              {draft.questions.length} {draft.questions.length === 1 ? "question" : "questions"}
            </span>
            {skipRuleCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                <GitBranch className="h-3 w-3" />
                {skipRuleCount} skip {skipRuleCount === 1 ? "rule" : "rules"}
              </span>
            )}
          </div>
          {draft.description && (
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {draft.description}
            </p>
          )}
        </div>
      </header>

      <ol className="max-h-64 divide-y divide-border/60 overflow-y-auto px-4 py-1 text-xs">
        {draft.questions.map((q, idx) => (
          <li key={`${q.text}-${idx}`} className="py-2.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="font-medium text-foreground">
                <span className="mr-1.5 text-muted-foreground">{idx + 1}.</span>
                {q.text}
                {q.required && <span className="ml-0.5 text-destructive">*</span>}
              </p>
              <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {q.type.replace(/_/g, " ")}
              </span>
            </div>
            {(q.options.length > 0 || q.showIf) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                {q.options.length > 0 && (
                  <span className="truncate max-w-md">
                    {q.options.join(" · ")}
                  </span>
                )}
                {q.showIf && (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-300">
                    <GitBranch className="h-2.5 w-2.5" />
                    {formatSkipRuleSummary(q.showIf)}
                  </span>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-border/70 bg-muted/20 px-4 py-2.5">
        <button
          type="button"
          onClick={() => handleOpenBuilder("form")}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <ClipboardList className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          Create Form
          <ArrowRight className="h-3 w-3" />
        </button>
        <button
          type="button"
          onClick={() => handleOpenBuilder("study")}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-emerald-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
        >
          <Microscope className="h-3.5 w-3.5" />
          Create Study
          <ArrowRight className="h-3 w-3" />
        </button>
      </footer>
    </section>
  );
}
