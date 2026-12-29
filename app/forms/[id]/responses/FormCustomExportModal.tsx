"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Download,
  Filter,
  Loader2,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Input";
import { parseRowRangeIndices } from "@/lib/rowSelection";
import {
  extractFormAnswerDisplay,
  filterFormResponses,
  type FormAnswerFilterOperator,
  type FormExportFormat,
  type FormExportResponseItem,
} from "@/lib/forms/exportSelection";

export interface FormExportQuestionOption {
  id: string;
  text: string;
  type: string;
  options?: Array<{ id: string; text: string; value: string }>;
}

export interface FormExportModalResponse {
  id: string;
  submittedAt: string;
  respondentCode?: string;
  participantName?: string;
  isGuest?: boolean;
  collectionMethod?: string;
  answers: Record<string, { textValue: string | null; numberValue: number | null }>;
}

interface FormCustomExportModalProps {
  formId: string;
  formTitle: string;
  questions: FormExportQuestionOption[];
  responses: FormExportModalResponse[];
  initialSelectedResponseIds?: string[];
  buttonLabel?: string;
  buttonClassName?: string;
}

const FORMAT_OPTIONS: Array<{
  id: FormExportFormat;
  label: string;
  ext: string;
}> = [
  { id: "xlsx", label: "Excel (.xlsx)", ext: "xlsx" },
  { id: "csv", label: "CSV (.csv)", ext: "csv" },
];

const FILTER_OPERATORS: Array<{
  id: FormAnswerFilterOperator;
  label: string;
  needsValue: boolean;
}> = [
  { id: "equals", label: "Equals", needsValue: true },
  { id: "not_equals", label: "Does not equal", needsValue: true },
  { id: "contains", label: "Contains text", needsValue: true },
  { id: "gte", label: "Number ≥", needsValue: true },
  { id: "lte", label: "Number ≤", needsValue: true },
  { id: "is_present", label: "Is answered", needsValue: false },
  { id: "is_missing", label: "Is missing", needsValue: false },
];

export function FormCustomExportModal({
  formId,
  formTitle,
  questions,
  responses,
  initialSelectedResponseIds,
  buttonLabel = "Filter & Custom Export",
  buttonClassName = "",
}: FormCustomExportModalProps) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<FormExportFormat>("xlsx");

  // Column toggles
  const [includeSubmissionNumber, setIncludeSubmissionNumber] = useState(true);
  const [includeRespondentCode, setIncludeRespondentCode] = useState(true);
  const [includeCollectionMethod, setIncludeCollectionMethod] = useState(true);
  const [includeSubmittedAt, setIncludeSubmittedAt] = useState(true);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(
    () => new Set(questions.map((q) => q.id))
  );
  const [questionQuery, setQuestionQuery] = useState("");

  // Row selection & filtering
  const [selectedResponseIds, setSelectedResponseIds] = useState<Set<string>>(
    () =>
      new Set(
        initialSelectedResponseIds && initialSelectedResponseIds.length > 0
          ? initialSelectedResponseIds
          : responses.map((r) => r.id)
      )
  );
  const [rowQuery, setRowQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "GUEST" | "SIGNED_IN">("ALL");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filterQuestionId, setFilterQuestionId] = useState("");
  const [filterOperator, setFilterOperator] = useState<FormAnswerFilterOperator>("equals");
  const [filterValue, setFilterValue] = useState("");
  const [rowRangeExpr, setRowRangeExpr] = useState("");

  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  // Normalize responses once for shared filter helper
  const normalizedResponses = useMemo<
    Array<FormExportResponseItem & { raw: FormExportModalResponse }>
  >(() => {
    return responses.map((r) => ({
      id: r.id,
      respondentCode: r.respondentCode || r.id,
      collectionMethod: r.collectionMethod || "SELF",
      submittedAt: r.submittedAt,
      answers: Object.entries(r.answers || {}).map(([questionId, val]) => ({
        questionId,
        textValue: val?.textValue ?? null,
        numberValue: val?.numberValue ?? null,
      })),
      raw: r,
    }));
  }, [responses]);

  useEffect(() => {
    if (!open) return;
    setSelectedQuestionIds(new Set(questions.map((q) => q.id)));
    setSelectedResponseIds(
      new Set(
        initialSelectedResponseIds && initialSelectedResponseIds.length > 0
          ? initialSelectedResponseIds
          : responses.map((r) => r.id)
      )
    );
    setError("");
  }, [open, questions, responses, initialSelectedResponseIds]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const filteredQuestions = useMemo(() => {
    const q = questionQuery.trim().toLowerCase();
    if (!q) return questions;
    return questions.filter((item) => item.text.toLowerCase().includes(q));
  }, [questions, questionQuery]);

  const activeFilterQuestion = useMemo(
    () => questions.find((q) => q.id === filterQuestionId) ?? null,
    [questions, filterQuestionId]
  );

  const currentOperatorMeta = useMemo(
    () => FILTER_OPERATORS.find((op) => op.id === filterOperator) ?? FILTER_OPERATORS[0],
    [filterOperator]
  );

  const indexedFilteredRows = useMemo(() => {
    const baseFiltered = filterFormResponses(normalizedResponses, {
      searchQuery: rowQuery,
      dateFrom,
      dateTo,
      answerFilter: filterQuestionId
        ? {
            questionId: filterQuestionId,
            operator: filterOperator,
            value: filterValue,
          }
        : null,
    }).filter((item) => {
      if (sourceFilter === "GUEST") return item.raw.isGuest === true;
      if (sourceFilter === "SIGNED_IN") return item.raw.isGuest === false;
      return true;
    });

    const rowNumberMap = new Map(normalizedResponses.map((r, i) => [r.id, i + 1]));
    return baseFiltered.map((item) => ({
      item,
      rowNumber: rowNumberMap.get(item.id) ?? 1,
    }));
  }, [
    normalizedResponses,
    rowQuery,
    dateFrom,
    dateTo,
    filterQuestionId,
    filterOperator,
    filterValue,
    sourceFilter,
  ]);

  const hasActiveRowFilters = Boolean(
    rowQuery.trim() ||
      sourceFilter !== "ALL" ||
      dateFrom ||
      dateTo ||
      filterQuestionId
  );

  const previewQuestions = useMemo(
    () => questions.filter((q) => selectedQuestionIds.has(q.id)).slice(0, 3),
    [questions, selectedQuestionIds]
  );

  const selectedColumnCount =
    (includeSubmissionNumber ? 1 : 0) +
    (includeRespondentCode ? 1 : 0) +
    (includeCollectionMethod ? 1 : 0) +
    (includeSubmittedAt ? 1 : 0) +
    selectedQuestionIds.size;

  function toggleQuestion(id: string) {
    setSelectedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleResponse(id: string) {
    setSelectedResponseIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectOnlyFilteredRows() {
    setError("");
    setSelectedResponseIds(new Set(indexedFilteredRows.map(({ item }) => item.id)));
  }

  function applyRowRange() {
    const indices = parseRowRangeIndices(rowRangeExpr, responses.length);
    if (indices.length === 0) {
      setError(`Enter a valid row range between 1 and ${responses.length} (e.g. 1-15, 22).`);
      return;
    }
    setError("");
    setSelectedResponseIds(new Set(indices.map((i) => responses[i].id)));
  }

  function clearFilters() {
    setRowQuery("");
    setSourceFilter("ALL");
    setDateFrom("");
    setDateTo("");
    setFilterQuestionId("");
    setFilterOperator("equals");
    setFilterValue("");
  }

  async function handleExport() {
    if (selectedColumnCount === 0) {
      setError("Select at least 1 column to export.");
      return;
    }
    if (selectedResponseIds.size === 0) {
      setError("Select at least 1 row to export.");
      return;
    }

    setExporting(true);
    setError("");
    try {
      const orderedQuestionIds = questions
        .filter((q) => selectedQuestionIds.has(q.id))
        .map((q) => q.id);
      const orderedResponseIds = responses
        .filter((r) => selectedResponseIds.has(r.id))
        .map((r) => r.id);

      const res = await fetch(`/api/forms/${encodeURIComponent(formId)}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format,
          includedResponseIds: orderedResponseIds,
          includedQuestionIds: orderedQuestionIds,
          includeSubmissionNumber,
          includeRespondentCode,
          includeCollectionMethod,
          includeSubmittedAt,
        }),
      });

      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "Export failed.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const nameMatch = disposition.match(/filename="([^"]+)"/i);
      const formatConfig = FORMAT_OPTIONS.find((f) => f.id === format)!;
      const slug =
        formTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "tinat-form";
      const filename = nameMatch?.[1] || `${slug}-filtered.${formatConfig.ext}`;

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export selected data.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={responses.length === 0}
        onClick={() => setOpen(true)}
        className={`gap-1.5 text-xs ${buttonClassName}`}
        title={
          responses.length === 0
            ? "Collect responses before exporting"
            : "Filter responses and pick exact rows and columns to export"
        }
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        <span>{buttonLabel}</span>
      </Button>

      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="custom-form-export-title"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-border bg-card shadow-xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                <div>
                  <h2 id="custom-form-export-title" className="text-sm font-semibold text-foreground">
                    Filter &amp; Custom Export — Select Rows &amp; Columns
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Filter submissions by answer, source, or date, then choose exact columns and rows to export.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close custom export dialog"
                  className="rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Format & Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Export format">
                  {FORMAT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormat(opt.id)}
                      className={`rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors ${
                        format === opt.id
                          ? "border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {selectedResponseIds.size} / {responses.length} rows · {selectedColumnCount} cols
                </span>
              </div>

              {/* Split Body: Columns + Filter & Rows */}
              <div className="grid min-h-0 flex-1 divide-y divide-border overflow-hidden lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                {/* Left: Columns */}
                <div className="flex min-h-0 flex-col p-4 lg:col-span-5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Columns ({selectedColumnCount})
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeSubmissionNumber(true);
                          setIncludeRespondentCode(true);
                          setIncludeCollectionMethod(true);
                          setIncludeSubmittedAt(true);
                          setSelectedQuestionIds(new Set(questions.map((q) => q.id)));
                        }}
                        className="text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeSubmissionNumber(false);
                          setIncludeRespondentCode(false);
                          setIncludeCollectionMethod(false);
                          setIncludeSubmittedAt(false);
                          setSelectedQuestionIds(new Set(questions.map((q) => q.id)));
                        }}
                        className="text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Questions only
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludeSubmissionNumber(false);
                          setIncludeRespondentCode(false);
                          setIncludeCollectionMethod(false);
                          setIncludeSubmittedAt(false);
                          setSelectedQuestionIds(new Set());
                        }}
                        className="text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="relative mb-2">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      value={questionQuery}
                      onChange={(e) => setQuestionQuery(e.target.value)}
                      placeholder="Filter columns…"
                      className="h-8 pl-8 text-xs"
                    />
                  </div>

                  <div className="min-h-0 flex-1 space-y-1 overflow-y-auto rounded-sm border border-border bg-background p-2 text-xs">
                    {[
                      {
                        label: "Submission #",
                        checked: includeSubmissionNumber,
                        onChange: setIncludeSubmissionNumber,
                      },
                      {
                        label: "Respondent Code",
                        checked: includeRespondentCode,
                        onChange: setIncludeRespondentCode,
                      },
                      {
                        label: "Collection Method",
                        checked: includeCollectionMethod,
                        onChange: setIncludeCollectionMethod,
                      },
                      {
                        label: "Submitted At",
                        checked: includeSubmittedAt,
                        onChange: setIncludeSubmittedAt,
                      },
                    ].map((meta) => (
                      <label
                        key={meta.label}
                        className="flex cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          checked={meta.checked}
                          onChange={(e) => meta.onChange(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                        />
                        <span className="font-medium text-foreground">{meta.label}</span>
                      </label>
                    ))}

                    <div className="my-1 border-t border-border/60 pt-1" />

                    {filteredQuestions.map((q) => (
                      <label
                        key={q.id}
                        className="flex cursor-pointer items-start gap-2 rounded-xs px-2 py-1.5 hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedQuestionIds.has(q.id)}
                          onChange={() => toggleQuestion(q.id)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded border-input text-emerald-600"
                        />
                        <span className="min-w-0 flex-1 text-foreground leading-snug">
                          {q.text}
                          <span className="ml-1.5 text-[10px] text-muted-foreground">
                            ({q.type.replace(/_/g, " ")})
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Right: Filtering & Row Selection */}
                <div className="flex min-h-0 flex-col p-4 lg:col-span-7">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Filter &amp; Select Rows ({selectedResponseIds.size} selected · {indexedFilteredRows.length} matching)
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={selectOnlyFilteredRows}
                        className="text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        Select {hasActiveRowFilters ? "matching" : "all"} ({indexedFilteredRows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedResponseIds(new Set())}
                        className="text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Filter Controls */}
                  <div className="mb-2.5 space-y-2 rounded-sm border border-border bg-muted/20 p-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[160px] flex-1">
                        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                          value={rowQuery}
                          onChange={(e) => setRowQuery(e.target.value)}
                          placeholder="Search code or answer…"
                          className="h-7.5 pl-8 text-xs"
                        />
                      </div>
                      <select
                        aria-label="Filter by source"
                        value={sourceFilter}
                        onChange={(e) =>
                          setSourceFilter(e.target.value as "ALL" | "GUEST" | "SIGNED_IN")
                        }
                        className="h-7.5 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                      >
                        <option value="ALL">All sources</option>
                        <option value="GUEST">Guest Link</option>
                        <option value="SIGNED_IN">Signed-in Link</option>
                      </select>
                      <input
                        type="date"
                        aria-label="Date from"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        title="Submitted on or after"
                        className="h-7.5 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                      />
                      <input
                        type="date"
                        aria-label="Date to"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        title="Submitted on or before"
                        className="h-7.5 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                      />
                    </div>

                    {/* Question-level filter condition */}
                    <div className="flex flex-wrap items-center gap-2">
                      <Filter className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <select
                        aria-label="Filter by question answer"
                        value={filterQuestionId}
                        onChange={(e) => {
                          setFilterQuestionId(e.target.value);
                          setFilterValue("");
                        }}
                        className="h-7.5 min-w-[150px] flex-1 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                      >
                        <option value="">Filter by question answer (optional)…</option>
                        {questions.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.text}
                          </option>
                        ))}
                      </select>

                      {filterQuestionId && (
                        <>
                          <select
                            aria-label="Filter condition"
                            value={filterOperator}
                            onChange={(e) =>
                              setFilterOperator(e.target.value as FormAnswerFilterOperator)
                            }
                            className="h-7.5 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                          >
                            {FILTER_OPERATORS.map((op) => (
                              <option key={op.id} value={op.id}>
                                {op.label}
                              </option>
                            ))}
                          </select>

                          {currentOperatorMeta.needsValue &&
                            (activeFilterQuestion?.options &&
                            activeFilterQuestion.options.length > 0 &&
                            (filterOperator === "equals" || filterOperator === "not_equals") ? (
                              <select
                                aria-label="Filter option value"
                                value={filterValue}
                                onChange={(e) => setFilterValue(e.target.value)}
                                className="h-7.5 min-w-[130px] flex-1 rounded-sm border border-border bg-background px-2 text-xs text-foreground"
                              >
                                <option value="">Choose option…</option>
                                {activeFilterQuestion.options.map((opt) => (
                                  <option key={opt.id} value={opt.text}>
                                    {opt.text}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <Input
                                value={filterValue}
                                onChange={(e) => setFilterValue(e.target.value)}
                                placeholder="Value…"
                                className="h-7.5 min-w-[110px] flex-1 text-xs"
                              />
                            ))}
                        </>
                      )}

                      {hasActiveRowFilters && (
                        <button
                          type="button"
                          onClick={clearFilters}
                          className="text-[11px] font-medium text-muted-foreground hover:text-foreground underline"
                        >
                          Reset filters
                        </button>
                      )}
                    </div>

                    {/* Range selector */}
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={rowRangeExpr}
                        onChange={(e) => setRowRangeExpr(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            applyRowRange();
                          }
                        }}
                        placeholder="Select row numbers (e.g. 1-15, 20)"
                        className="h-7.5 flex-1 text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={applyRowRange}
                        className="h-7.5 px-2.5 text-[11px]"
                      >
                        Apply range
                      </Button>
                    </div>
                  </div>

                  {/* Row Table */}
                  <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-border bg-background text-xs">
                    {indexedFilteredRows.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground">
                        No responses match the current filters.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-muted/80 backdrop-blur-xs border-b border-border text-muted-foreground">
                          <tr>
                            <th className="p-2 w-8 text-center">✓</th>
                            <th className="p-2 w-10">#</th>
                            <th className="p-2 whitespace-nowrap">Respondent</th>
                            <th className="p-2 whitespace-nowrap">Submitted</th>
                            {previewQuestions.map((q) => (
                              <th
                                key={q.id}
                                className="p-2 max-w-[140px] truncate"
                                title={q.text}
                              >
                                {q.text}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                          {indexedFilteredRows.map(({ item, rowNumber }) => {
                            const checked = selectedResponseIds.has(item.id);
                            return (
                              <tr
                                key={item.id}
                                onClick={() => toggleResponse(item.id)}
                                className={`cursor-pointer transition-colors ${
                                  checked
                                    ? "bg-emerald-500/5 hover:bg-emerald-500/10"
                                    : "hover:bg-muted/30"
                                }`}
                              >
                                <td
                                  className="p-2 text-center"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="checkbox"
                                    aria-label={`Select row ${rowNumber}`}
                                    checked={checked}
                                    onChange={() => toggleResponse(item.id)}
                                    className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                                  />
                                </td>
                                <td className="p-2 font-mono text-muted-foreground">
                                  {rowNumber}
                                </td>
                                <td className="p-2 font-mono whitespace-nowrap">
                                  Resp{" "}
                                  {item.respondentCode
                                    .replace("resp_", "")
                                    .slice(0, 8)
                                    .toUpperCase()}
                                </td>
                                <td className="p-2 whitespace-nowrap text-muted-foreground">
                                  {new Date(item.submittedAt).toLocaleDateString()}
                                </td>
                                {previewQuestions.map((q) => {
                                  const ans = item.answers.find(
                                    (a) => a.questionId === q.id
                                  );
                                  const disp = extractFormAnswerDisplay(ans) || "—";
                                  return (
                                    <td
                                      key={q.id}
                                      className="p-2 max-w-[140px] truncate text-foreground"
                                      title={disp}
                                    >
                                      {disp}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/20 px-5 py-3">
                <div className="text-xs text-destructive font-medium min-h-[1rem]">
                  {error}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setOpen(false)}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={exporting || selectedResponseIds.size === 0 || selectedColumnCount === 0}
                    onClick={handleExport}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5"
                  >
                    {exporting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>
                      Export {selectedResponseIds.size}{" "}
                      {selectedResponseIds.size === 1 ? "row" : "rows"} × {selectedColumnCount}{" "}
                      {selectedColumnCount === 1 ? "col" : "cols"}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
