"use client";

import { Printer } from "lucide-react";
import { getButtonClasses } from "@/app/components/ui/Button";

export interface PrintableQuestion {
  id: string;
  text: string;
  type: string;
  required?: boolean;
  scaleMin?: number | null;
  scaleMax?: number | null;
  scaleMinLabel?: string | null;
  scaleMaxLabel?: string | null;
  options?: Array<{ id: string; text: string }>;
  rows?: Array<{ id: string; text: string }>;
}

interface PrintableQuestionnaireButtonProps {
  studyTitle: string;
  studyCategory?: string | null;
  studyObjective?: string | null;
  questions: PrintableQuestion[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function PrintableQuestionnaireButton({
  studyTitle,
  studyCategory,
  studyObjective,
  questions,
}: PrintableQuestionnaireButtonProps) {
  const handlePrint = () => {
    const win = window.open("", "_blank");
    if (!win) return;

    const questionsHtml = questions
      .map((q, idx) => {
        const reqBadge = q.required !== false ? `<span class="req">*</span>` : "";
        let bodyHtml = "";

        if (q.type === "YES_NO") {
          bodyHtml = `
            <div class="opts-inline">
              <div class="opt"><span class="box"></span> Yes</div>
              <div class="opt"><span class="box"></span> No</div>
            </div>`;
        } else if (q.type === "SINGLE_CHOICE" || q.type === "DROPDOWN") {
          bodyHtml = `<div class="opts">${(q.options || [])
            .map((o) => `<div class="opt"><span class="circle"></span> ${escapeHtml(o.text)}</div>`)
            .join("")}</div>`;
        } else if (q.type === "MULTIPLE_CHOICE") {
          bodyHtml = `
            <div class="hint">Select all that apply</div>
            <div class="opts">${(q.options || [])
              .map((o) => `<div class="opt"><span class="box"></span> ${escapeHtml(o.text)}</div>`)
              .join("")}</div>`;
        } else if (q.type === "LINEAR_SCALE") {
          const min = q.scaleMin ?? 1;
          const max = q.scaleMax ?? 5;
          const nums = Array.from({ length: Math.max(2, max - min + 1) }, (_, i) => min + i);
          bodyHtml = `
            <div class="scale-row">
              <span class="scale-lbl">${escapeHtml(q.scaleMinLabel || String(min))}</span>
              <div class="scale-boxes">
                ${nums.map((n) => `<div class="scale-cell"><span class="circle"></span><span>${n}</span></div>`).join("")}
              </div>
              <span class="scale-lbl">${escapeHtml(q.scaleMaxLabel || String(max))}</span>
            </div>`;
        } else if (
          (q.type === "MULTIPLE_CHOICE_GRID" || q.type === "CHECKBOX_GRID") &&
          q.rows &&
          q.rows.length > 0 &&
          q.options &&
          q.options.length > 0
        ) {
          const markClass = q.type === "CHECKBOX_GRID" ? "box" : "circle";
          bodyHtml = `
            <table class="grid-table">
              <thead>
                <tr>
                  <th></th>
                  ${q.options.map((o) => `<th>${escapeHtml(o.text)}</th>`).join("")}
                </tr>
              </thead>
              <tbody>
                ${q.rows
                  .map(
                    (r) => `
                  <tr>
                    <td class="row-lbl">${escapeHtml(r.text)}</td>
                    ${q.options!.map(() => `<td><span class="${markClass}"></span></td>`).join("")}
                  </tr>`
                  )
                  .join("")}
              </tbody>
            </table>`;
        } else if (q.type === "LONG_TEXT") {
          bodyHtml = `
            <div class="write-lines">
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
            </div>`;
        } else {
          const hint =
            q.type === "NUMBER"
              ? "Numeric value"
              : q.type === "DATE"
              ? "YYYY / MM / DD"
              : q.type === "TIME"
              ? "HH : MM"
              : "Response";
          bodyHtml = `
            <div class="write-inline">
              <span class="hint">${hint}:</span>
              <div class="line-short"></div>
            </div>`;
        }

        return `
          <div class="question">
            <div class="q-title"><span class="q-num">${idx + 1}.</span> ${escapeHtml(q.text)} ${reqBadge}</div>
            ${bodyHtml}
          </div>`;
      })
      .join("");

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(studyTitle)} — Paper Questionnaire</title>
  <style>
    @page { size: A4; margin: 18mm 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #111827;
      margin: 0;
      padding: 24px;
      line-height: 1.45;
      font-size: 12.5px;
      background: #ffffff;
    }
    .doc { max-width: 760px; margin: 0 auto; }
    .header {
      border-bottom: 2px solid #047857;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #047857;
      margin-bottom: 4px;
    }
    h1 { font-size: 18px; margin: 0 0 6px; font-weight: 700; }
    .objective { font-size: 11.5px; color: #4b5563; margin: 0; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 12px;
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 10px 12px;
      margin-bottom: 16px;
      background: #f9fafb;
      font-size: 11px;
    }
    .meta-field { border-bottom: 1px solid #9ca3af; padding-bottom: 4px; color: #374151; }
    .consent {
      border: 1px solid #d1d5db;
      border-radius: 4px;
      padding: 9px 12px;
      margin-bottom: 18px;
      font-size: 11px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .question {
      padding: 10px 0 12px;
      border-bottom: 1px solid #e5e7eb;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .q-title { font-weight: 600; font-size: 12.5px; margin-bottom: 7px; }
    .q-num { color: #047857; font-weight: 700; margin-right: 4px; }
    .req { color: #dc2626; font-weight: 700; }
    .hint { font-size: 10.5px; color: #6b7280; margin-bottom: 5px; }
    .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 16px; padding-left: 16px; }
    .opts-inline { display: flex; gap: 24px; padding-left: 16px; }
    .opt { display: flex; align-items: center; gap: 7px; font-size: 12px; }
    .box {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1.3px solid #374151;
      border-radius: 2px;
      flex-shrink: 0;
    }
    .circle {
      display: inline-block;
      width: 12px;
      height: 12px;
      border: 1.3px solid #374151;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .scale-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding-left: 16px;
      margin-top: 4px;
    }
    .scale-lbl { font-size: 10.5px; color: #4b5563; max-width: 120px; }
    .scale-boxes { display: flex; gap: 14px; }
    .scale-cell { display: flex; align-items: center; gap: 4px; font-size: 11.5px; }
    .write-lines { padding-left: 16px; margin-top: 4px; }
    .line { border-bottom: 1px solid #9ca3af; height: 22px; width: 100%; }
    .write-inline { display: flex; align-items: flex-end; gap: 8px; padding-left: 16px; margin-top: 4px; }
    .line-short { border-bottom: 1px solid #9ca3af; height: 18px; width: 220px; }
    .grid-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 6px;
      font-size: 11px;
    }
    .grid-table th, .grid-table td {
      border: 1px solid #d1d5db;
      padding: 5px 6px;
      text-align: center;
    }
    .grid-table td.row-lbl { text-align: left; font-weight: 500; }
    @media print {
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="doc">
    <div class="header">
      <div class="brand">Tinat Health Research${studyCategory ? " · " + escapeHtml(studyCategory) : ""} · Paper Questionnaire</div>
      <h1>${escapeHtml(studyTitle)}</h1>
      ${studyObjective ? `<p class="objective">${escapeHtml(studyObjective)}</p>` : ""}
    </div>

    <div class="meta-grid">
      <div class="meta-field">Respondent ID:</div>
      <div class="meta-field">Enumerator / Site:</div>
      <div class="meta-field">Date:</div>
    </div>

    <div class="consent">
      <span class="box"></span>
      <span>Participant informed consent obtained (verbal or written) prior to starting this questionnaire.</span>
    </div>

    ${questionsHtml}
  </div>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  };

  return (
    <button
      type="button"
      onClick={handlePrint}
      className={getButtonClasses("outline", "md", "w-full justify-start gap-2")}
    >
      <Printer className="w-4 h-4" />
      <span>Printable Paper Questionnaire</span>
    </button>
  );
}
