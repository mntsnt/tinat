"use client";

import { useMemo, useState } from "react";

export type SupervisorSubmission = {
  id: string;
  respondentCode: string;
  collectorName?: string;
  submittedAt: string;
  durationSeconds?: number | null;
  reviewStatus: "PENDING" | "APPROVED" | "FLAGGED" | "REJECTED";
  deviceMetadata?: unknown;
  anomalyFlags?: string[];
};

export function SupervisorReviewQueue({
  submissions,
  onReview,
}: {
  submissions: SupervisorSubmission[];
  onReview: (id: string, status: SupervisorSubmission["reviewStatus"], notes?: string) => Promise<void>;
}) {
  const [filter, setFilter] = useState("ALL");
  const [busyId, setBusyId] = useState("");
  const visible = useMemo(() => filter === "ALL" ? submissions : submissions.filter((submission) => submission.reviewStatus === filter), [filter, submissions]);

  async function review(submission: SupervisorSubmission, status: SupervisorSubmission["reviewStatus"]) {
    setBusyId(submission.id);
    try {
      await onReview(submission.id, status);
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border p-3">
        <h2 className="text-sm font-bold text-foreground">Supervisor review queue</h2>
        <select value={filter} onChange={(event) => setFilter(event.target.value)} className="h-8 rounded-md border border-border bg-background px-2 text-xs">
          {["ALL", "PENDING", "FLAGGED", "APPROVED", "REJECTED"].map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-muted/50 text-muted-foreground">
            <tr><th className="px-3 py-2">Respondent</th><th className="px-3 py-2">Collector</th><th className="px-3 py-2">Submitted</th><th className="px-3 py-2">Duration</th><th className="px-3 py-2">Flags</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr>
          </thead>
          <tbody>
            {visible.map((submission) => (
              <tr key={submission.id} className="border-t border-border">
                <td className="px-3 py-3 font-mono">{submission.respondentCode}</td>
                <td className="px-3 py-3">{submission.collectorName || "—"}</td>
                <td className="px-3 py-3">{new Date(submission.submittedAt).toLocaleString()}</td>
                <td className="px-3 py-3">{submission.durationSeconds == null ? "—" : `${submission.durationSeconds}s`}</td>
                <td className="px-3 py-3">{submission.anomalyFlags?.length ? submission.anomalyFlags.join(", ") : "None"}</td>
                <td className="px-3 py-3"><span className="rounded-full bg-muted px-2 py-1">{submission.reviewStatus}</span></td>
                <td className="px-3 py-3">
                  <div className="flex gap-1">
                    <button disabled={busyId === submission.id} onClick={() => void review(submission, "APPROVED")} className="rounded-md bg-emerald-600 px-2 py-1 text-white disabled:opacity-50">Approve</button>
                    <button disabled={busyId === submission.id} onClick={() => void review(submission, "FLAGGED")} className="rounded-md border border-amber-500 px-2 py-1 text-amber-700 disabled:opacity-50">Flag</button>
                    <button disabled={busyId === submission.id} onClick={() => void review(submission, "REJECTED")} className="rounded-md border border-red-500 px-2 py-1 text-red-700 disabled:opacity-50">Reject</button>
                  </div>
                </td>
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">No submissions match this filter.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
