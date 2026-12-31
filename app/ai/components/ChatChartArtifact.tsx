"use client";

import { useMemo } from "react";
import { BarChart3, Download } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ChartArtifactPoint {
  label: string;
  value?: number;
  estimate?: number;
  ciLow?: number;
  ciHigh?: number;
  [key: string]: string | number | undefined;
}

export interface ChartArtifactSpec {
  chartType: "bar" | "horizontal_bar" | "line" | "area" | "pie" | "forest";
  subtitle?: string;
  xLabel?: string;
  yLabel?: string;
  unit?: string;
  data: ChartArtifactPoint[];
}

const CHART_COLORS = ["#10b981", "#0d9488", "#059669", "#64748b", "#f59e0b", "#3b82f6", "#ec4899"];

function normalizeSpec(raw: unknown): ChartArtifactSpec | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const rawType = typeof obj.chartType === "string" ? obj.chartType.toLowerCase().trim() : "bar";
  const allowedTypes = new Set(["bar", "horizontal_bar", "line", "area", "pie", "forest"]);
  const chartType = (allowedTypes.has(rawType) ? rawType : "bar") as ChartArtifactSpec["chartType"];

  if (!Array.isArray(obj.data) || obj.data.length === 0) return null;

  const data: ChartArtifactPoint[] = obj.data
    .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
    .slice(0, 40)
    .map((row) => {
      const label = String(row.label ?? row.name ?? row.category ?? row.variable ?? "").trim();
      const val = typeof row.value === "number" ? row.value : Number(row.value);
      const est = typeof row.estimate === "number" ? row.estimate : Number(row.estimate);
      const low = typeof row.ciLow === "number" ? row.ciLow : Number(row.ciLow);
      const high = typeof row.ciHigh === "number" ? row.ciHigh : Number(row.ciHigh);
      return {
        label: label || "Item",
        ...(Number.isFinite(val) ? { value: val } : {}),
        ...(Number.isFinite(est) ? { estimate: est } : {}),
        ...(Number.isFinite(low) ? { ciLow: low } : {}),
        ...(Number.isFinite(high) ? { ciHigh: high } : {}),
      };
    })
    .filter((row) =>
      chartType === "forest"
        ? typeof row.estimate === "number" && typeof row.ciLow === "number" && typeof row.ciHigh === "number"
        : typeof row.value === "number"
    );

  if (data.length === 0) return null;

  return {
    chartType,
    subtitle: typeof obj.subtitle === "string" ? obj.subtitle.trim() : undefined,
    xLabel: typeof obj.xLabel === "string" ? obj.xLabel.trim() : undefined,
    yLabel: typeof obj.yLabel === "string" ? obj.yLabel.trim() : undefined,
    unit: typeof obj.unit === "string" ? obj.unit.trim() : undefined,
    data,
  };
}

function downloadChartCsv(title: string, spec: ChartArtifactSpec) {
  const escapeCsv = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const headers =
    spec.chartType === "forest"
      ? ["Label", "Estimate", "CI Low", "CI High"]
      : ["Label", "Value"];
  const rows = spec.data.map((row) =>
    spec.chartType === "forest"
      ? [row.label, String(row.estimate ?? ""), String(row.ciLow ?? ""), String(row.ciHigh ?? "")]
      : [row.label, String(row.value ?? "")]
  );
  const csv = [headers.map(escapeCsv).join(","), ...rows.map((r) => r.map(escapeCsv).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title.replace(/\s+/g, "_").toLowerCase()}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function ForestPlotView({ data }: { data: ChartArtifactPoint[] }) {
  const minVal = Math.min(0.2, ...data.map((d) => d.ciLow ?? 1));
  const maxVal = Math.max(2, ...data.map((d) => d.ciHigh ?? 1));
  const span = Math.max(0.5, maxVal - minVal);
  const pct = (value: number) => Math.max(0, Math.min(100, ((value - minVal) / span) * 100));
  const nullLine = pct(1);

  return (
    <div className="space-y-2.5 px-4 py-4">
      <div className="grid grid-cols-[minmax(120px,1.2fr)_minmax(140px,2fr)_auto] items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <span>Predictor</span>
        <span>Odds Ratio (95% CI)</span>
        <span className="text-right">aOR [95% CI]</span>
      </div>
      <div className="space-y-2">
        {data.map((row) => {
          const est = row.estimate ?? 1;
          const low = row.ciLow ?? est;
          const high = row.ciHigh ?? est;
          return (
            <div
              key={row.label}
              className="grid grid-cols-[minmax(120px,1.2fr)_minmax(140px,2fr)_auto] items-center gap-3 text-xs"
            >
              <span className="truncate font-medium text-foreground" title={row.label}>
                {row.label}
              </span>
              <div className="relative h-6 rounded-sm bg-muted/40">
                <div
                  className="absolute inset-y-0 w-px border-l border-dashed border-muted-foreground/60"
                  style={{ left: `${nullLine}%` }}
                  title="Null effect (1.0)"
                />
                <div
                  className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-emerald-600 dark:bg-emerald-400"
                  style={{
                    left: `${pct(low)}%`,
                    width: `${Math.max(1, pct(high) - pct(low))}%`,
                  }}
                />
                <div
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-600 ring-2 ring-card dark:bg-emerald-400"
                  style={{ left: `${pct(est)}%` }}
                />
              </div>
              <span className="whitespace-nowrap text-right font-mono text-[11px] text-foreground">
                {est.toFixed(2)} [{low.toFixed(2)}–{high.toFixed(2)}]
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex justify-between pt-1 text-[11px] text-muted-foreground">
        <span>{minVal.toFixed(1)}</span>
        <span>Dashed line = 1.0 (no association)</span>
        <span>{maxVal.toFixed(1)}</span>
      </div>
    </div>
  );
}

export function ChatChartArtifact({ title, rawJson }: { title: string; rawJson: string }) {
  const spec = useMemo(() => {
    try {
      return normalizeSpec(JSON.parse(rawJson));
    } catch {
      return null;
    }
  }, [rawJson]);

  if (!spec) {
    return (
      <div
        role="alert"
        className="my-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive"
      >
        Could not display the chart data for &ldquo;{title}&rdquo;.
      </div>
    );
  }

  return (
    <section
      aria-label={title}
      className="not-prose my-4 overflow-hidden rounded-lg border border-border bg-card shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/30 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <BarChart3 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">{title}</h3>
            {spec.subtitle && (
              <p className="truncate text-[11px] text-muted-foreground">{spec.subtitle}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => downloadChartCsv(title, spec)}
          className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </button>
      </header>

      {spec.chartType === "forest" ? (
        <ForestPlotView data={spec.data} />
      ) : (
        <div className="h-64 w-full px-3 py-4">
          <ResponsiveContainer width="100%" height="100%">
            {spec.chartType === "line" ? (
              <LineChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            ) : spec.chartType === "area" ? (
              <AreaChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="value" stroke="#10b981" fill="#10b981" fillOpacity={0.18} strokeWidth={2} />
              </AreaChart>
            ) : spec.chartType === "pie" ? (
              <PieChart>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Pie
                  data={spec.data}
                  dataKey="value"
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  label={({ name, value }) => `${name}: ${value}${spec.unit || ""}`}
                >
                  {spec.data.map((entry, idx) => (
                    <Cell key={`${entry.label}-${idx}`} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            ) : spec.chartType === "horizontal_bar" ? (
              <BarChart
                data={spec.data}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis type="number" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={120}
                  tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" fill="#10b981" radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : (
              <BarChart data={spec.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    borderColor: "var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
