"use client";

import { useState } from "react";
import {
  BarChart3,
  Check,
  ChevronDown,
  Database,
  Loader2,
  MessageSquare,
  Sparkles,
} from "lucide-react";

export type AIActivityStepKind =
  | "history"
  | "study"
  | "stats"
  | "generate";

export interface AIActivityStep {
  id: string;
  kind: AIActivityStepKind;
  label: string;
  detail?: string;
  status: "running" | "done";
}

interface AIActivityStepsProps {
  steps: AIActivityStep[];
  isRunning?: boolean;
}

function StepIcon({ kind, status }: { kind: AIActivityStepKind; status: "running" | "done" }) {
  if (status === "running") {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400" />;
  }
  switch (kind) {
    case "study":
      return <Database className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    case "stats":
      return <BarChart3 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    case "history":
      return <MessageSquare className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
    case "generate":
    default:
      return <Sparkles className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  }
}

export function AIActivitySteps({ steps, isRunning = false }: AIActivityStepsProps) {
  const [expanded, setExpanded] = useState(false);

  if (steps.length === 0) return null;

  const activeStep = steps.find((step) => step.status === "running");
  const isOpen = expanded;
  const countLabel = `${steps.length} ${steps.length === 1 ? "step" : "steps"}`;
  const summaryLabel = isRunning && activeStep
    ? activeStep.label
    : `Processed ${countLabel}`;

  return (
    <div className="mb-2.5 max-w-xl rounded-lg border border-border/80 bg-muted/25">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted/50 rounded-lg"
      >
        <span className="flex min-w-0 items-center gap-2">
          {isRunning ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          )}
          <span className="truncate font-medium">{summaryLabel}</span>
          <span className="shrink-0 text-[11px] text-muted-foreground">· {countLabel}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <div className="space-y-1 border-t border-border/60 px-3 py-2">
          {steps.map((step) => (
            <div
              key={step.id}
              className="flex items-start gap-2 py-0.5 text-xs"
            >
              <span className="mt-0.5">
                <StepIcon kind={step.kind} status={step.status} />
              </span>
              <div className="min-w-0 flex-1">
                <span className="font-medium text-foreground">{step.label}</span>
                {step.detail && (
                  <span className="ml-1.5 text-[11px] text-muted-foreground">
                    {step.detail}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
