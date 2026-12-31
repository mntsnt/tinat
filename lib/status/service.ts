import { prisma } from "@/lib/prisma";

export type ServiceHealthState = "operational" | "degraded" | "outage";

export interface StatusComponentItem {
  id: string;
  name: string;
  target: string;
  status: ServiceHealthState;
  detail: string;
  latencyMs?: number | null;
}

export interface StatusGroup {
  id: string;
  name: string;
  status: ServiceHealthState;
  items: StatusComponentItem[];
}

export interface PlatformStatusSnapshot {
  overall: ServiceHealthState;
  headline: string;
  checkedAt: string;
  dbLatencyMs: number | null;
  groups: StatusGroup[];
}

function isAnyEnvSet(...keys: string[]): boolean {
  return keys.some((key) => Boolean(process.env[key]?.trim()));
}

export function summarizeStatusGroup(items: StatusComponentItem[]): ServiceHealthState {
  if (items.some((item) => item.status === "outage")) return "outage";
  if (items.some((item) => item.status === "degraded")) return "degraded";
  return "operational";
}

export function summarizeOverallStatus(groups: StatusGroup[]): {
  overall: ServiceHealthState;
  headline: string;
} {
  if (groups.some((group) => group.status === "outage")) {
    return {
      overall: "outage",
      headline: "Service disruption detected",
    };
  }
  if (groups.some((group) => group.status === "degraded")) {
    return {
      overall: "degraded",
      headline: "Partial service degradation",
    };
  }
  return {
    overall: "operational",
    headline: "All services are operational",
  };
}

async function checkDatabase(): Promise<{
  status: ServiceHealthState;
  latencyMs: number | null;
}> {
  const startedAt = process.hrtime.bigint();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: "operational",
      latencyMs: Math.max(1, Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000)),
    };
  } catch (error) {
    console.error("[Status] Database health check failed:", error);
    return {
      status: "outage",
      latencyMs: null,
    };
  }
}

export async function getPlatformStatusSnapshot(): Promise<PlatformStatusSnapshot> {
  const db = await checkDatabase();
  const authConfigured = Boolean(process.env.AUTH_SECRET?.trim());
  const smtpConfigured = Boolean(
    process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()
  );
  const aiConfigured = isAnyEnvSet(
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_1",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "GOOGLE_AI_KEY",
    "GOOGLE_API_KEY",
    "GROQ_API_KEY",
    "GROQ_API_KEY_1",
    "GROQ_API_KEY_2",
    "GROQ_API_KEY_3",
    "OPENROUTER_API_KEY",
    "OPENROUTER_API_KEY_1",
    "OPENROUTER_API_KEY_2",
    "OPENROUTER_API_KEY_3"
  );

  const rawGroups: Array<Omit<StatusGroup, "status">> = [
    {
      id: "platform",
      name: "Core Platform",
      items: [
        {
          id: "web",
          name: "Web Portal & API",
          target: "tinat.et",
          status: "operational",
          detail: "Next.js application runtime serving pages and API routes.",
        },
        {
          id: "database",
          name: "PostgreSQL Database",
          target: "Primary datastore",
          status: db.status,
          detail:
            db.status === "operational"
              ? `Live query responded in ${db.latencyMs} ms.`
              : "Database connection check failed.",
          latencyMs: db.latencyMs,
        },
      ],
    },
    {
      id: "auth",
      name: "Authentication & Access",
      items: [
        {
          id: "sessions",
          name: "Sessions & Verification",
          target: "/api/auth/*",
          status: authConfigured && db.status === "operational" ? "operational" : db.status === "outage" ? "outage" : "degraded",
          detail: authConfigured
            ? "Session signing and verification endpoints active."
            : "Session signing secret is not configured in this environment.",
        },
      ],
    },
    {
      id: "research",
      name: "Studies, Forms & Exports",
      items: [
        {
          id: "collection",
          name: "Survey Collection & De-identified Exports",
          target: "/api/studies/*",
          status: db.status,
          detail:
            db.status === "operational"
              ? "Study publishing, response collection, and export pipelines available."
              : "Waiting on primary database availability.",
        },
      ],
    },
    {
      id: "email",
      name: "Email Delivery",
      items: [
        {
          id: "smtp",
          name: "Verification & Notification Mail",
          target: "SMTP Relay",
          status: smtpConfigured ? "operational" : "degraded",
          detail: smtpConfigured
            ? "SMTP sender credentials configured for verification and alerts."
            : "SMTP credentials are not configured in this environment.",
        },
      ],
    },
    {
      id: "ai",
      name: "Research AI & Literature",
      items: [
        {
          id: "ai-tools",
          name: "Tinat AI & Analysis Assistants",
          target: "/api/ai/*",
          status: aiConfigured ? "operational" : "degraded",
          detail: aiConfigured
            ? "AI model provider keys configured for analysis and Academy assistance."
            : "AI provider keys are not configured in this environment.",
        },
      ],
    },
  ];

  const groups: StatusGroup[] = rawGroups.map((group) => ({
    ...group,
    status: summarizeStatusGroup(group.items),
  }));

  const summary = summarizeOverallStatus(groups);

  return {
    overall: summary.overall,
    headline: summary.headline,
    checkedAt: new Date().toISOString(),
    dbLatencyMs: db.latencyMs,
    groups,
  };
}
