"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Download, Loader2, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { parseRowRangeIndices } from "@/lib/rowSelection";
import type { StudyOperationalizedScore } from "@/lib/export/studyDataset";

export type StudyExportFormat = "csv" | "excel" | "spss" | "r" | "stata";

export interface ExportQuestionOption {
  id: string;
  text: string;
  type: string;
}

export interface ExportResponsePreview {
  id: string;
  respondentCode: string;
  submittedAt: string;
  answers: Array<{
    questionId: string;
    textValue: string | null;
    numberValue: number | null;
  }>;
}

interface StudyCustomExportModalProps {
  studyId: string;
  studyTitle: string;
  questions: ExportQuestionOption[];
  responses: ExportResponsePreview[];
  initialSelectedResponseIds?: string[];
  operationalizedScores?: StudyOperationalizedScore[];
  buttonLabel?: string;
  buttonClassName?: string;
}

const FORMAT_OPTIONS: Array<{
  id: StudyExportFormat;
  label: string;
  endpointSuffix: string;
  fallbackExt: string;
}> = [
  { id: "csv", label: "CSV (.csv)", endpointSuffix: "", fallbackExt: "csv" },
  { id: "excel", label: "Excel (.xlsx)", endpointSuffix: "/excel", fallbackExt: "xlsx" },
  { id: "spss", label: "SPSS (.sav)", endpointSuffix: "/spss", fallbackExt: "sav" },
  { id: "r", label: "R / RStudio (.zip)", endpointSuffix: "/r", fallbackExt: "zip" },
  { id: "stata", label: "Stata (.zip)", endpointSuffix: "/stata", fallbackExt: "zip" },
];

function formatCellPreview(
  ans?: ExportResponsePreview["answers"][number]
): string {
  if (!ans) return "—";
  if (ans.numberValue !== null) return String(ans.numberValue);
  if (!ans.textValue) return "—";
  try {
    const parsed: unknown = JSON.parse(ans.textValue);
    return Array.isArray(parsed) ? parsed.join("; ") : ans.textValue;
  } catch {
    return ans.textValue;
  }
}

export function StudyCustomExportModal({
  studyId,
  studyTitle,
  questions,
  responses,
  initialSelectedResponseIds,
  operationalizedScores = [],
  buttonLabel = "Custom Export",
  buttonClassName = "",
}: StudyCustomExportModalProps) {
  const [open, setOpen] = useState(false);
  const [format, setFormat] = useState<StudyExportFormat>("csv");
  const [includeRespondentCode, setIncludeRespondentCode] = useState(true);
  const [includeSubmittedAt, setIncludeSubmittedAt] = useState(true);
  const [includeOperationalizedScores, setIncludeOperationalizedScores] = useState(true);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<Set<string>>(
    () => new Set(questions.map((q) => q.id))
  );
  const [selectedResponseIds, setSelectedResponseIds] = useState<Set<string>>(
    () =>
      new Set(
        initialSelectedResponseIds && initialSelectedResponseIds.length > 0
          ? initialSelectedResponseIds
          : responses.map((r) => r.id)
      )
  );
  const [questionQuery, setQuestionQuery] = useState("");
  const [rowQuery, setRowQuery] = useState("");
  const [rowRangeExpr, setRowRangeExpr] = useState("");
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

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

  const answerLookup = useMemo(() => {
    const map = new Map<string, Map<string, ExportResponsePreview["answers"][number]>>();
    for (const resp of responses) {
      map.set(resp.id, new Map(resp.answers.map((a) => [a.questionId, a])));
    }
    return map;
  }, [responses]);

  const indexedRows = useMemo(() => {
    const needle = rowQuery.trim().toLowerCase();
    return responses
      .map((resp, idx) => ({ resp, rowNumber: idx + 1 }))
      .filter(({ resp }) => {
        if (!needle) return true;
        if (resp.respondentCode.toLowerCase().includes(needle)) return true;
        if (resp.submittedAt.toLowerCase().includes(needle)) return true;
        return resp.answers.some((a) =>
          formatCellPreview(a).toLowerCase().includes(needle)
        );
      });
  }, [responses, rowQuery]);

  const previewQuestions = useMemo(
    () => questions.filter((q) => selectedQuestionIds.has(q.id)).slice(0, 4),
    [questions, selectedQuestionIds]
  );

  const selectedColumnCount =
    (includeRespondentCode ? 1 : 0) +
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

  function applyRowRange() {
    const indices = parseRowRangeIndices(rowRangeExpr, responses.length);
    if (indices.length === 0) {
      setError(`Enter a valid row range between 1 and ${responses.length} (e.g. 1-20, 25).`);
      return;
    }
    setError("");
    setSelectedResponseIds(new Set(indices.map((i) => responses[i].id)));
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
      const formatConfig = FORMAT_OPTIONS.find((f) => f.id === format)!;
      const orderedQuestionIds = questions
        .filter((q) => selectedQuestionIds.has(q.id))
        .map((q) => q.id);
      const orderedResponseIds = responses
        .filter((r) => selectedResponseIds.has(r.id))
        .map((r) => r.id);

      const supportsScores = format === "spss" || format === "r" || format === "stata";
      const res = await fetch(
        `/api/studies/${encodeURIComponent(studyId)}/export${formatConfig.endpointSuffix}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            includedResponseIds: orderedResponseIds,
            includedQuestionIds: orderedQuestionIds,
            includeRespondentCode,
            includeSubmittedAt,
            ...(supportsScores && includeOperationalizedScores && operationalizedScores.length > 0
              ? { operationalizedScores }
              : {}),
          }),
        }
      );

      if (!res.ok) {
        const payload = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(payload?.error || "Export failed.");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const nameMatch = disposition.match(/filename="([^"]+)"/i);
      const slug =
        studyTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "tinat-study";
      const filename = nameMatch?.[1] || `${slug}-custom.${formatConfig.fallbackExt}`;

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
            : "Select specific rows and columns to export"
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
            aria-labelledby="custom-study-export-title"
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
                  <h2 id="custom-study-export-title" className="text-sm font-semibold text-foreground">
                    Custom Export — Choose Rows &amp; Columns
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    De-identification rules still apply to all exported subsets.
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

              {/* Format & Summary Strip */}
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

              {/* Split Body: Columns + Rows */}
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
                          setIncludeRespondentCode(true);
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
                          setIncludeRespondentCode(false);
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
                          setIncludeRespondentCode(false);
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
                    <label className="flex cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 hover:bg-muted/50">
                      <input
                        type="checkbox"
                        checked={includeRespondentCode}
                        onChange={(e) => setIncludeRespondentCode(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                      />
                      <span className="font-medium text-foreground">Respondent Code</span>
                      <span className="ml-auto text-[10px] text-muted-foreground">ID</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 rounded-xs px-2 py-1.5 hover:bg-muted/50">
                      <input
                        type="checkbox"
                        checked={includeSubmittedAt}
                        onChange={(e) => setIncludeSubmittedAt(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                      />
                      <span className="font-medium text-foreground">Submission Timestamp</span>
                      <span className="ml-auto text-[10px] text-muted-foreground">DATETIME</span>
                    </label>
                    {operationalizedScores.length > 0 && (format === "spss" || format === "r" || format === "stata") && (
                      <label className="flex cursor-pointer items-center gap-2 rounded-xs bg-emerald-500/5 px-2 py-1.5 hover:bg-emerald-500/10">
                        <input
                          type="checkbox"
                          checked={includeOperationalizedScores}
                          onChange={(e) => setIncludeOperationalizedScores(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                        />
                        <span className="font-medium text-emerald-800 dark:text-emerald-300">
                          Operationalized Scores ({operationalizedScores.length})
                        </span>
                        <span className="ml-auto text-[10px] text-emerald-700 dark:text-emerald-400">DERIVED</span>
                      </label>
                    )}

                    <div className="my-1 border-t border-border" />

                    {filteredQuestions.map((q, idx) => (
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
                        <span className="min-w-0 flex-1 text-foreground">
                          <span className="mr-1 font-mono text-[10px] text-muted-foreground">
                            Q{idx + 1}.
                          </span>
                          {q.text}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Right: Rows */}
                <div className="flex min-h-0 flex-col p-4 lg:col-span-7">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Rows ({selectedResponseIds.size} / {responses.length})
                    </span>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedResponseIds(new Set(indexedRows.map((r) => r.resp.id)))
                        }
                        className="text-emerald-700 hover:underline dark:text-emerald-400"
                      >
                        Select matching ({indexedRows.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedResponseIds(new Set(responses.map((r) => r.id)))}
                        className="text-muted-foreground hover:text-foreground hover:underline"
                      >
                        All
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

                  <div className="mb-2 flex flex-wrap gap-2">
                    <div className="relative min-w-[160px] flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        value={rowQuery}
                        onChange={(e) => setRowQuery(e.target.value)}
                        placeholder="Search rows by code or answer…"
                        className="h-8 pl-8 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Input
                        value={rowRangeExpr}
                        onChange={(e) => setRowRangeExpr(e.target.value)}
                        placeholder="Range: 1-25, 30"
                        className="h-8 w-36 text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={applyRowRange}
                        className="h-8 text-xs"
                      >
                        Apply
                      </Button>
                    </div>
                  </div>

                  <div className="min-h-0 flex-1 overflow-auto rounded-sm border border-border bg-background">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 border-b border-border bg-muted/80 backdrop-blur-xs">
                        <tr>
                          <th className="w-8 px-2.5 py-2">
                            <input
                              type="checkbox"
                              aria-label="Toggle all matching rows"
                              checked={
                                indexedRows.length > 0 &&
                                indexedRows.every((r) => selectedResponseIds.has(r.resp.id))
                              }
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedResponseIds(
                                    (prev) =>
                                      new Set([
                                        ...prev,
                                        ...indexedRows.map((r) => r.resp.id),
                                      ])
                                  );
                                } else {
                                  const matching = new Set(indexedRows.map((r) => r.resp.id));
                                  setSelectedResponseIds(
                                    (prev) =>
                                      new Set([...prev].filter((id) => !matching.has(id)))
                                  );
                                }
                              }}
                              className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                            />
                          </th>
                          <th className="px-2 py-2 font-mono text-[10px] text-muted-foreground">#</th>
                          <th className="px-2.5 py-2 font-medium text-foreground">Code</th>
                          <th className="px-2.5 py-2 font-medium text-foreground">Submitted</th>
                          {previewQuestions.map((q) => (
                            <th
                              key={q.id}
                              className="max-w-[140px] truncate px-2.5 py-2 font-medium text-foreground"
                              title={q.text}
                            >
                              {q.text}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {indexedRows.map(({ resp, rowNumber }) => {
                          const rowMap = answerLookup.get(resp.id);
                          return (
                            <tr
                              key={resp.id}
                              onClick={() => toggleResponse(resp.id)}
                              className="cursor-pointer hover:bg-muted/35"
                            >
                              <td className="px-2.5 py-1.5" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={selectedResponseIds.has(resp.id)}
                                  onChange={() => toggleResponse(resp.id)}
                                  aria-label={`Select row ${rowNumber}`}
                                  className="h-3.5 w-3.5 rounded border-input text-emerald-600"
                                />
                              </td>
                              <td className="px-2 py-1.5 font-mono text-[10px] text-muted-foreground">
                                {rowNumber}
                              </td>
                              <td className="px-2.5 py-1.5 font-mono text-[11px] text-foreground">
                                {resp.respondentCode.slice(0, 10)}
                              </td>
                              <td className="whitespace-nowrap px-2.5 py-1.5 text-[11px] text-muted-foreground">
                                {new Date(resp.submittedAt).toLocaleDateString()}
                              </td>
                              {previewQuestions.map((q) => (
                                <td
                                  key={q.id}
                                  className="max-w-[140px] truncate px-2.5 py-1.5 text-[11px] text-foreground"
                                >
                                  {formatCellPreview(rowMap?.get(q.id))}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3">
                <div className="text-xs text-destructive">{error}</div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={exporting || selectedResponseIds.size === 0 || selectedColumnCount === 0}
                    onClick={() => void handleExport()}
                    className="gap-1.5 bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-700"
                  >
                    {exporting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Exporting…
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        Export Selected ({selectedResponseIds.size} × {selectedColumnCount})
                      </>
                    )}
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
