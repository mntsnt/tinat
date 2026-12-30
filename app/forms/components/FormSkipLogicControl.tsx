"use client";

import React from "react";
import { GitBranch, X } from "lucide-react";
import {
  FORM_SKIP_OPERATOR_LABELS,
  FORM_SKIP_OPERATORS,
  type FormSkipOperator,
} from "@/lib/forms/skipLogic";

export interface DraftSkipRule {
  dependsOnId: string;
  operator: FormSkipOperator;
  value: string;
}

export interface PriorQuestionCandidate {
  id: string;
  order: number; // 0-based
  text: string;
  type: string;
  options: string[];
  scaleMin?: number | null;
  scaleMax?: number | null;
}

interface FormSkipLogicControlProps {
  disabled?: boolean;
  priorQuestions: PriorQuestionCandidate[];
  rule: DraftSkipRule | null | undefined;
  onChange: (rule: DraftSkipRule | null) => void;
}

function getSuggestedOptions(parent: PriorQuestionCandidate | undefined): string[] {
  if (!parent) return [];
  if (parent.type === "YES_NO") return ["Yes", "No"];
  if (["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(parent.type)) {
    return parent.options.map((o) => o.trim()).filter(Boolean);
  }
  if (parent.type === "LINEAR_SCALE") {
    const min = typeof parent.scaleMin === "number" ? parent.scaleMin : 1;
    const max = typeof parent.scaleMax === "number" ? parent.scaleMax : 5;
    return Array.from({ length: Math.max(0, max - min + 1) }, (_, idx) => String(min + idx));
  }
  return [];
}

function getAllowedOperators(parentType: string | undefined): readonly FormSkipOperator[] {
  if (!parentType) return FORM_SKIP_OPERATORS;
  if (parentType === "YES_NO" || parentType === "SINGLE_CHOICE" || parentType === "DROPDOWN") {
    return ["EQUALS", "NOT_EQUALS"];
  }
  if (parentType === "MULTIPLE_CHOICE") {
    return ["EQUALS", "NOT_EQUALS", "CONTAINS"];
  }
  if (parentType === "NUMBER" || parentType === "LINEAR_SCALE") {
    return ["EQUALS", "NOT_EQUALS", "GREATER_THAN", "LESS_THAN_OR_EQUAL"];
  }
  return ["EQUALS", "NOT_EQUALS", "CONTAINS"];
}

export function FormSkipLogicControl({
  disabled = false,
  priorQuestions,
  rule,
  onChange,
}: FormSkipLogicControlProps) {
  if (priorQuestions.length === 0) return null;

  const selectedParent = rule
    ? priorQuestions.find((q) => q.id === rule.dependsOnId)
    : undefined;
  const activeRule = rule && selectedParent ? rule : null;
  const suggestedOptions = getSuggestedOptions(selectedParent);
  const allowedOperators = getAllowedOperators(selectedParent?.type);

  function handleEnable() {
    const fallbackParent = priorQuestions[priorQuestions.length - 1];
    const options = getSuggestedOptions(fallbackParent);
    onChange({
      dependsOnId: fallbackParent.id,
      operator: "EQUALS",
      value: options[0] ?? "",
    });
  }

  function handleParentChange(newParentId: string) {
    const nextParent = priorQuestions.find((q) => q.id === newParentId);
    if (!nextParent) return;
    const nextOps = getAllowedOperators(nextParent.type);
    const nextOptions = getSuggestedOptions(nextParent);
    const nextOp =
      activeRule && nextOps.includes(activeRule.operator)
        ? activeRule.operator
        : "EQUALS";
    const keepValue =
      activeRule &&
      (nextOptions.length === 0 || nextOptions.includes(activeRule.value));
    onChange({
      dependsOnId: nextParent.id,
      operator: nextOp,
      value: keepValue ? activeRule.value : (nextOptions[0] ?? ""),
    });
  }

  if (!activeRule) {
    if (disabled) return null;
    return (
      <div className="pt-2">
        <button
          type="button"
          onClick={handleEnable}
          className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <GitBranch className="h-3 w-3" />
          <span>Add skip logic</span>
        </button>
      </div>
    );
  }

  const useDropdownForValue =
    suggestedOptions.length > 0 &&
    activeRule.operator !== "CONTAINS" &&
    selectedParent?.type !== "SHORT_TEXT" &&
    selectedParent?.type !== "LONG_TEXT";

  return (
    <div className="mt-3 rounded-md border border-emerald-500/25 bg-emerald-500/5 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
          <GitBranch className="h-3.5 w-3.5" />
          Only show if
        </span>

        <select
          aria-label="Depends on question"
          disabled={disabled}
          value={activeRule.dependsOnId}
          onChange={(e) => handleParentChange(e.target.value)}
          className="h-7.5 max-w-[220px] rounded-sm border border-border bg-background px-2 text-xs text-foreground disabled:opacity-70"
        >
          {priorQuestions.map((pq) => {
            const label = pq.text.trim()
              ? `Q${pq.order + 1}: ${pq.text.trim().slice(0, 32)}${pq.text.trim().length > 32 ? "…" : ""}`
              : `Question ${pq.order + 1}`;
            return (
              <option key={pq.id} value={pq.id}>
                {label}
              </option>
            );
          })}
        </select>

        <select
          aria-label="Skip logic condition"
          disabled={disabled}
          value={activeRule.operator}
          onChange={(e) =>
            onChange({
              ...activeRule,
              operator: e.target.value as FormSkipOperator,
            })
          }
          className="h-7.5 rounded-sm border border-border bg-background px-2 text-xs text-foreground disabled:opacity-70"
        >
          {allowedOperators.map((op) => (
            <option key={op} value={op}>
              {FORM_SKIP_OPERATOR_LABELS[op]}
            </option>
          ))}
        </select>

        {useDropdownForValue ? (
          <select
            aria-label="Trigger answer value"
            disabled={disabled}
            value={activeRule.value}
            onChange={(e) => onChange({ ...activeRule, value: e.target.value })}
            className="h-7.5 max-w-[200px] rounded-sm border border-border bg-background px-2 text-xs text-foreground disabled:opacity-70"
          >
            <option value="">Select value…</option>
            {suggestedOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        ) : (
          <input
            type={selectedParent?.type === "NUMBER" ? "number" : "text"}
            aria-label="Trigger answer value"
            disabled={disabled}
            value={activeRule.value}
            onChange={(e) => onChange({ ...activeRule, value: e.target.value })}
            placeholder="Answer value"
            className="h-7.5 w-36 rounded-sm border border-border bg-background px-2 text-xs text-foreground disabled:opacity-70"
          />
        )}

        {!disabled && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label="Remove skip logic"
            title="Remove condition"
            className="ml-auto rounded-sm p-1 text-muted-foreground transition-colors hover:bg-background hover:text-destructive"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
