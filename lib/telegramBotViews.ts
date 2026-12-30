import { prisma } from "./prisma";
import { NON_FORM_STUDY_WHERE, TINAT_FORM_WHERE } from "./forms/classification";
import { getCompletedStudyLinksForUser } from "./identity/linkService";
import { searchUnifiedLiterature } from "./literatureSearch";
import {
  escapeTelegramHtml,
  sanitizeTelegramButtonUrl,
  sendTelegramDocument,
  sendTelegramMessage,
  type TelegramInlineKeyboard,
} from "./telegram";
import {
  buildAskDeckSvg,
  generateQrBuffers,
  renderAskDeckPng,
} from "./telegramMedia";

export interface BotUserContext {
  id: string;
  name: string;
  role: string;
  wallet: {
    balance: number;
    pendingBalance: number;
    totalEarned: number;
    totalWithdrawn: number;
  } | null;
}

export interface BotView {
  text: string;
  keyboard: TelegramInlineKeyboard;
}

function miniAppUrl(baseUrl: string, nextPath: string): string {
  return `${baseUrl}/tg?next=${encodeURIComponent(nextPath)}`;
}

function shorten(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function progressBar(current: number, target: number): string {
  if (target <= 0) return "";
  const ratio = Math.max(0, Math.min(1, current / target));
  const filled = Math.round(ratio * 8);
  return `${"▓".repeat(filled)}${"░".repeat(8 - filled)} ${Math.round(ratio * 100)}%`;
}

const SPARK_CHARS = ["▁", "▂", "▃", "▄", "▅", "▆", "▇", "█"];

function buildSparkline(counts: number[]): string {
  const max = Math.max(1, ...counts);
  return counts
    .map((count) => {
      if (count <= 0) return "·";
      const idx = Math.min(
        SPARK_CHARS.length - 1,
        Math.max(1, Math.round((count / max) * (SPARK_CHARS.length - 1)))
      );
      return SPARK_CHARS[idx];
    })
    .join(" ");
}

export function buildMenuKeyboard(role: string, baseUrl: string): TelegramInlineKeyboard {
  if (role === "RESEARCHER") {
    return [
      [
        { text: "My Studies", callbackData: "my_studies" },
        { text: "Search Papers", callbackData: "search_prompt" },
      ],
      [
        { text: "Status & Pace", callbackData: "status" },
        { text: "Collector Apps", callbackData: "collector_apps" },
      ],
      [
        { text: "Comments", callbackData: "comments" },
        { text: "My Forms", callbackData: "my_forms" },
      ],
      [
        { text: "QR Codes", callbackData: "qr_hub" },
        { text: "Tinat Ask", callbackData: "ask_menu" },
      ],
      [
        { text: "Open Tinat", webAppUrl: miniAppUrl(baseUrl, "/researcher") },
        { text: "Help", callbackData: "help" },
      ],
    ];
  }

  if (role === "ADMIN") {
    return [
      [
        { text: "Platform Overview", callbackData: "admin_overview" },
        { text: "Active Studies", callbackData: "admin_studies" },
      ],
      [
        { text: "Pending Ethics", callbackData: "admin_ethics" },
        { text: "Collector Apps", callbackData: "collector_apps" },
      ],
      [
        { text: "QR Codes", callbackData: "qr_hub" },
        { text: "Open Admin", webAppUrl: miniAppUrl(baseUrl, "/admin") },
        { text: "Help", callbackData: "help" },
      ],
    ];
  }

  return [
    [
      { text: "Browse Studies", callbackData: "browse_studies" },
      { text: "Saved Studies", callbackData: "saved_studies" },
    ],
    [
      { text: "My Submissions", callbackData: "submissions" },
      { text: "Wallet", callbackData: "wallet" },
    ],
    [
      { text: "Collector Mode", callbackData: "collector_mode" },
      { text: "My Forms", callbackData: "my_forms" },
    ],
    [
      { text: "QR Codes", callbackData: "qr_hub" },
      { text: "Tinat Ask", callbackData: "ask_menu" },
    ],
    [
      { text: "Open Tinat", webAppUrl: miniAppUrl(baseUrl, "/participant") },
      { text: "Help", callbackData: "help" },
    ],
  ];
}

export function buildHomeMenuView(user: BotUserContext, baseUrl: string): BotView {
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  let lines: string[];

  if (user.role === "RESEARCHER") {
    lines = [
      `Hello, <b>${escapeTelegramHtml(firstName)}</b>.`,
      "",
      "Tap a button below to manage your studies, forms, collector applications, comments, QR codes, or Tinat Ask.",
      "Send any research topic directly to search <b>PubMed</b>, <b>ScholarXiv</b> &amp; <b>ClinicalTrials.gov</b> in chat.",
      "",
      "<b>Try searching</b>",
      "<code>sleep quality medical students</code>",
      "<code>malaria vaccine ethiopia</code>",
      "",
      "Your researcher account is connected.",
    ];
  } else if (user.role === "ADMIN") {
    lines = [
      `Hello, <b>${escapeTelegramHtml(firstName)}</b>.`,
      "",
      "Tap a button below for platform overview metrics, active studies, pending ethics reviews, collector applications, or study QR codes.",
      "",
      "Your admin account is connected.",
    ];
  } else {
    lines = [
      `Hello, <b>${escapeTelegramHtml(firstName)}</b>.`,
      "",
      "Tap a button below to discover studies, check saved studies and submissions, view your Tinat Credits wallet, manage field collection, forms, QR codes, or Tinat Ask.",
      "",
      "Your participant account is connected.",
    ];
  }

  return {
    text: lines.join("\n"),
    keyboard: buildMenuKeyboard(user.role, baseUrl),
  };
}

export function buildHelpView(role: string): BotView {
  if (role === "RESEARCHER") {
    return {
      text: [
        "<b>Tinat Bot Commands (Researcher)</b>",
        "/menu — Interactive researcher menu",
        "/open — Launch Tinat Mini App",
        "/studies — Your studies &amp; progress",
        "/status — Summary &amp; 7-day response pace",
        "/search <i>topic</i> — Search PubMed, ScholarXiv &amp; ClinicalTrials.gov",
        "/qr — Study, form &amp; Ask QR codes (PNG + SVG)",
        "/ask — Tinat Ask QR &amp; answer decks (PNG + SVG)",
        "/unlink — Disconnect this Telegram account",
        "/help — Show this guide",
        "",
        "<i>Tip:</i> Send plain text directly to search literature.",
      ].join("\n"),
      keyboard: [
        [
          { text: "My Studies", callbackData: "my_studies" },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  if (role === "ADMIN") {
    return {
      text: [
        "<b>Tinat Bot Commands (Admin)</b>",
        "/menu — Interactive admin menu",
        "/open — Launch Admin Mini App",
        "/status — Platform overview",
        "/studies — Active studies",
        "/qr — Study &amp; form QR codes (PNG + SVG)",
        "/unlink — Disconnect this Telegram account",
        "/help — Show this guide",
      ].join("\n"),
      keyboard: [
        [
          { text: "Platform Overview", callbackData: "admin_overview" },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  return {
    text: [
      "<b>Tinat Bot Commands (Participant)</b>",
      "/menu — Interactive participant menu",
      "/open — Launch Tinat Mini App",
      "/studies — Browse open studies",
      "/status — Completed studies, credits &amp; collector summary",
      "/wallet — Tinat Credits balance",
      "/qr — Study, form &amp; Ask QR codes (PNG + SVG)",
      "/ask — Tinat Ask QR &amp; answer decks (PNG + SVG)",
      "/unlink — Disconnect this Telegram account",
      "/help — Show this guide",
    ].join("\n"),
    keyboard: [
      [
        { text: "Browse Studies", callbackData: "browse_studies" },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export function buildSearchPromptView(baseUrl: string): BotView {
  return {
    text: [
      "<b>Literature Search</b>",
      "Send any health topic directly in chat (or use <code>/search topic</code>) to pull results from <b>PubMed</b>, <b>ScholarXiv</b>, and <b>ClinicalTrials.gov</b>.",
      "",
      "<b>Examples (tap to copy)</b>",
      "<code>diabetes self care ethiopia</code>",
      "<code>maternal health antenatal visits</code>",
      "<code>hypertension prevalence addis ababa</code>",
    ].join("\n"),
    keyboard: [
      [
        { text: "Open Full Search", webAppUrl: miniAppUrl(baseUrl, "/researcher/literature") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export function buildWalletView(user: BotUserContext, baseUrl: string): BotView {
  const balance = user.wallet?.balance ?? 0;
  const pending = user.wallet?.pendingBalance ?? 0;
  const earned = user.wallet?.totalEarned ?? 0;
  const target = user.role === "RESEARCHER" ? "/researcher/studies" : "/participant/wallet";

  const lines = [
    "<b>Tinat Credits Wallet</b>",
    `Available: <b>${balance.toLocaleString()} TC</b>`,
    ...(pending > 0 ? [`Pending: <b>${pending.toLocaleString()} TC</b>`] : []),
    `Total earned: <b>${earned.toLocaleString()} TC</b>`,
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Open Wallet", webAppUrl: miniAppUrl(baseUrl, target) },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildStatusView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  if (user.role === "ADMIN") {
    return buildAdminOverviewView(baseUrl);
  }

  if (user.role === "RESEARCHER") {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [activeCount, totalResponses, recentResponses, pendingApps, recentStudyComments] =
      await Promise.all([
        prisma.study.count({
          where: { researcherId: user.id, status: "ACTIVE", ...NON_FORM_STUDY_WHERE },
        }),
        prisma.response.count({
          where: { study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE } },
        }),
        prisma.response.findMany({
          where: {
            submittedAt: { gte: sevenDaysAgo },
            study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
          },
          select: { submittedAt: true },
        }),
        prisma.collectorApplication.count({
          where: {
            status: "PENDING",
            study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
          },
        }),
        prisma.studyComment.findMany({
          where: {
            createdAt: { gte: sevenDaysAgo },
            study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
          },
          select: { id: true, parentId: true, userId: true, createdAt: true },
        }),
      ]);

    // Mirror dashboard logic: count only threads where a participant's latest comment lacks a researcher reply.
    const commentThreads = new Map<
      string,
      { latestParticipantAt: number | null; latestResearcherReplyAt: number | null }
    >();
    for (const c of recentStudyComments) {
      const threadId = c.parentId ?? c.id;
      const ts = c.createdAt.getTime();
      const entry = commentThreads.get(threadId) ?? {
        latestParticipantAt: null,
        latestResearcherReplyAt: null,
      };
      if (c.userId === user.id) {
        if (c.parentId !== null && (entry.latestResearcherReplyAt === null || ts > entry.latestResearcherReplyAt)) {
          entry.latestResearcherReplyAt = ts;
        }
      } else if (entry.latestParticipantAt === null || ts > entry.latestParticipantAt) {
        entry.latestParticipantAt = ts;
      }
      commentThreads.set(threadId, entry);
    }
    const unansweredCommentsCount = Array.from(commentThreads.values()).filter(
      (t) =>
        t.latestParticipantAt !== null &&
        (t.latestResearcherReplyAt === null || t.latestResearcherReplyAt < t.latestParticipantAt)
    ).length;

    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Addis_Ababa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    const buckets = new Map<string, number>();
    for (const r of recentResponses) {
      const k = fmt.format(r.submittedAt);
      buckets.set(k, (buckets.get(k) ?? 0) + 1);
    }
    const counts = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(Date.now() - (6 - i) * 24 * 60 * 60 * 1000);
      return buckets.get(fmt.format(d)) ?? 0;
    });
    const weekTotal = counts.reduce((sum, n) => sum + n, 0);

    const lines = [
      `<b>Research Summary — ${escapeTelegramHtml(user.name)}</b>`,
      `Active studies: <b>${activeCount}</b>`,
      `Total responses: <b>${totalResponses}</b>`,
      `Last 7 days: <b>${weekTotal}</b> (${(weekTotal / 7).toFixed(1)}/day)`,
      `Pace: <code>${buildSparkline(counts)}</code>`,
      "",
      `Pending collector apps: <b>${pendingApps}</b>`,
      `Unanswered comments (7d): <b>${unansweredCommentsCount}</b>`,
    ];

    return {
      text: lines.join("\n"),
      keyboard: [
        [
          { text: "My Studies", callbackData: "my_studies" },
          { text: "Collector Apps", callbackData: "collector_apps" },
        ],
        [
          { text: "Open Dashboard", webAppUrl: miniAppUrl(baseUrl, "/researcher") },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const [completedLinks, openCount, assignedCount, pendingApps] = await Promise.all([
    getCompletedStudyLinksForUser(user.id),
    prisma.study.count({
      where: { status: "ACTIVE", isPrivate: false, ...NON_FORM_STUDY_WHERE },
    }),
    prisma.studyDataCollector.count({ where: { userId: user.id, study: NON_FORM_STUDY_WHERE } }),
    prisma.collectorApplication.count({ where: { applicantId: user.id, status: "PENDING", study: NON_FORM_STUDY_WHERE } }),
  ]);
  const balance = user.wallet?.balance ?? 0;

  return {
    text: [
      `<b>Participant Summary — ${escapeTelegramHtml(user.name)}</b>`,
      `Completed studies: <b>${completedLinks.length}</b>`,
      `Open public studies: <b>${openCount}</b>`,
      `Credits balance: <b>${balance.toLocaleString()} TC</b>`,
      `Assigned field studies: <b>${assignedCount}</b>`,
      ...(pendingApps > 0 ? [`Pending collector apps: <b>${pendingApps}</b>`] : []),
    ].join("\n"),
    keyboard: [
      [
        { text: "Browse Studies", callbackData: "browse_studies" },
        { text: "My Submissions", callbackData: "submissions" },
      ],
      [
        { text: "Open Dashboard", webAppUrl: miniAppUrl(baseUrl, "/participant") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildMyStudiesView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  if (user.role !== "RESEARCHER" && user.role !== "ADMIN") {
    return buildBrowseStudiesView(user, baseUrl);
  }

  const studies = await prisma.study.findMany({
    where: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
    select: {
      id: true,
      title: true,
      status: true,
      participantTarget: true,
      _count: { select: { responses: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 6,
  });

  if (studies.length === 0) {
    return {
      text: "<b>My Studies</b>\nYou haven't created any studies yet.",
      keyboard: [
        [
          { text: "Create Study", webAppUrl: miniAppUrl(baseUrl, "/researcher/studies/new") },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const lines = ["<b>My Studies</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  studies.forEach((study, idx) => {
    const progress =
      study.participantTarget > 0
        ? `${study._count.responses}/${study.participantTarget}`
        : `${study._count.responses} responses`;
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(shorten(study.title, 48))}</b>\n    ${study.status} · ${progress}`
    );
    keyboard.push([
      {
        text: `${idx + 1}. ${shorten(study.title, 34)}`,
        callbackData: `study:${study.id}`,
      },
    ]);
  });

  keyboard.push([
    { text: "All Studies", webAppUrl: miniAppUrl(baseUrl, "/researcher/studies") },
    { text: "Menu", callbackData: "menu" },
  ]);

  return { text: lines.join("\n"), keyboard };
}

export async function buildStudyDetailView(
  user: BotUserContext,
  studyId: string,
  baseUrl: string
): Promise<BotView> {
  const study = await prisma.study.findFirst({
    where: { id: studyId, ...NON_FORM_STUDY_WHERE },
    select: {
      id: true,
      title: true,
      category: true,
      status: true,
      rewardCredits: true,
      participantTarget: true,
      researcherId: true,
      _count: {
        select: {
          responses: true,
          questions: true,
          comments: true,
          collectorApplications: { where: { status: "PENDING" } },
        },
      },
    },
  });

  if (!study || (study.researcherId !== user.id && user.role !== "ADMIN")) {
    return {
      text: "Study not found or you do not have access.",
      keyboard: [[{ text: "My Studies", callbackData: "my_studies" }, { text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = [
    `<b>${escapeTelegramHtml(study.title)}</b>`,
    `${study.status}${study.category ? ` · ${escapeTelegramHtml(study.category)}` : ""}`,
    "",
    `Questions: <b>${study._count.questions}</b>`,
    `Reward: <b>${study.rewardCredits > 0 ? `${study.rewardCredits} TC` : "Open"}</b>`,
    study.participantTarget > 0
      ? `Responses: <b>${study._count.responses} / ${study.participantTarget}</b>\n<code>${progressBar(study._count.responses, study.participantTarget)}</code>`
      : `Responses: <b>${study._count.responses}</b>`,
    `Pending collector apps: <b>${study._count.collectorApplications}</b>`,
    `Comments: <b>${study._count.comments}</b>`,
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Open Study", webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${study.id}`) },
        { text: "Analyze", webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${study.id}?view=visualizations`) },
      ],
      [
        { text: "Collectors", webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${study.id}?view=collectors`) },
        { text: "Discussion", webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${study.id}?view=discussion`) },
      ],
      [
        { text: "Export Responses", callbackData: `export_study:${study.id}` },
        { text: "QR Code (PNG + SVG)", callbackData: `qr_study:${study.id}` },
      ],
      [
        { text: "Back to Studies", callbackData: "my_studies" },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildMyFormsView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const forms = await prisma.study.findMany({
    where: { researcherId: user.id, ...TINAT_FORM_WHERE },
    select: {
      id: true,
      title: true,
      status: true,
      _count: { select: { responses: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 6,
  });

  if (forms.length === 0) {
    return {
      text: "<b>My Forms</b>\nYou haven't created any Tinat Forms yet.",
      keyboard: [
        [
          { text: "Open Forms", webAppUrl: miniAppUrl(baseUrl, "/forms") },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const lines = ["<b>My Forms</b>", "Tap any form to export responses (CSV / Excel) or get its QR code."];
  const keyboard: TelegramInlineKeyboard = [];

  forms.forEach((form, idx) => {
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(shorten(form.title, 48))}</b>\n    ${form.status} · ${form._count.responses} responses`
    );
    keyboard.push([
      {
        text: `${idx + 1}. ${shorten(form.title, 30)}`,
        callbackData: `form:${form.id}`,
      },
    ]);
  });

  keyboard.push([
    { text: "Open Forms", webAppUrl: miniAppUrl(baseUrl, "/forms") },
    { text: "Menu", callbackData: "menu" },
  ]);

  return { text: lines.join("\n"), keyboard };
}

export async function buildFormDetailView(
  user: BotUserContext,
  formId: string,
  baseUrl: string
): Promise<BotView> {
  const form = await prisma.study.findFirst({
    where: { id: formId, ...TINAT_FORM_WHERE },
    select: {
      id: true,
      title: true,
      status: true,
      researcherId: true,
      _count: { select: { responses: true, questions: true } },
    },
  });

  if (!form || (form.researcherId !== user.id && user.role !== "ADMIN")) {
    return {
      text: "Form not found or you do not have access.",
      keyboard: [[{ text: "My Forms", callbackData: "my_forms" }, { text: "Menu", callbackData: "menu" }]],
    };
  }

  return {
    text: [
      `<b>${escapeTelegramHtml(form.title)}</b>`,
      `${form.status} · ${form._count.questions} questions · <b>${form._count.responses}</b> responses`,
      "",
      "Export form responses as <b>CSV</b> or <b>Excel (.xlsx)</b>, or download its QR code (PNG + SVG).",
    ].join("\n"),
    keyboard: [
      [
        { text: "Export CSV", callbackData: `exp_form_csv:${form.id}` },
        { text: "Export Excel (.xlsx)", callbackData: `exp_form_xlsx:${form.id}` },
      ],
      [
        { text: "QR Code (PNG + SVG)", callbackData: `qr_form:${form.id}` },
        { text: "Open Responses", webAppUrl: miniAppUrl(baseUrl, `/forms/${form.id}/responses`) },
      ],
      [
        { text: "Back to Forms", callbackData: "my_forms" },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildStudyExportMenuView(
  user: BotUserContext,
  studyId: string
): Promise<BotView> {
  const study = await prisma.study.findFirst({
    where: { id: studyId, ...NON_FORM_STUDY_WHERE },
    select: {
      id: true,
      title: true,
      researcherId: true,
      _count: { select: { responses: true } },
    },
  });

  if (!study || (study.researcherId !== user.id && user.role !== "ADMIN")) {
    return {
      text: "Study not found or you do not have access.",
      keyboard: [[{ text: "My Studies", callbackData: "my_studies" }, { text: "Menu", callbackData: "menu" }]],
    };
  }

  return {
    text: [
      `<b>Export Study Responses</b>`,
      `<b>${escapeTelegramHtml(study.title)}</b>`,
      `Responses: <b>${study._count.responses}</b> (coded &amp; de-identified)`,
      "",
      "Choose a file format to receive directly in chat:",
    ].join("\n"),
    keyboard: [
      [
        { text: "CSV", callbackData: `exp_study_csv:${study.id}` },
        { text: "Excel (.xlsx)", callbackData: `exp_study_xlsx:${study.id}` },
      ],
      [
        { text: "SPSS (.sav)", callbackData: `exp_study_spss:${study.id}` },
        { text: "R (.zip)", callbackData: `exp_study_r:${study.id}` },
      ],
      [
        { text: "Stata (.zip)", callbackData: `exp_study_stata:${study.id}` },
      ],
      [
        { text: "Back to Study", callbackData: `study:${study.id}` },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildCollectorAppsView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const whereClause =
    user.role === "ADMIN"
      ? { status: "PENDING" as const, study: NON_FORM_STUDY_WHERE }
      : {
          status: "PENDING" as const,
          study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
        };

  const apps = await prisma.collectorApplication.findMany({
    where: whereClause,
    select: {
      id: true,
      notes: true,
      applicant: { select: { name: true } },
      study: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (apps.length === 0) {
    return {
      text: "<b>Collector Applications</b>\nNo pending applications right now.",
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = ["<b>Pending Collector Applications</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  apps.forEach((app, idx) => {
    const notePart = app.notes?.trim() ? `\n    <i>${escapeTelegramHtml(shorten(app.notes, 70))}</i>` : "";
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(app.applicant.name)}</b> — ${escapeTelegramHtml(shorten(app.study.title, 40))}${notePart}`
    );
    keyboard.push([
      {
        text: `Review ${shorten(app.applicant.name, 20)}`,
        webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${app.study.id}?view=collectors`),
      },
    ]);
  });

  keyboard.push([{ text: "Menu", callbackData: "menu" }]);
  return { text: lines.join("\n"), keyboard };
}

export async function buildCommentsView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const comments = await prisma.studyComment.findMany({
    where: {
      userId: { not: user.id },
      study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
    },
    select: {
      id: true,
      text: true,
      user: { select: { name: true } },
      study: { select: { id: true, title: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (comments.length === 0) {
    return {
      text: "<b>Recent Comments</b>\nNo participant comments yet.",
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = ["<b>Recent Study Comments</b>"];
  const seenStudies = new Set<string>();
  const keyboard: TelegramInlineKeyboard = [];

  comments.forEach((c, idx) => {
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(c.user.name)}</b> on <i>${escapeTelegramHtml(shorten(c.study.title, 36))}</i>\n    “${escapeTelegramHtml(shorten(c.text, 90))}”`
    );
    if (!seenStudies.has(c.study.id) && keyboard.length < 3) {
      seenStudies.add(c.study.id);
      keyboard.push([
        {
          text: `Open ${shorten(c.study.title, 28)}`,
          webAppUrl: miniAppUrl(baseUrl, `/researcher/studies/${c.study.id}?view=discussion`),
        },
      ]);
    }
  });

  keyboard.push([{ text: "Menu", callbackData: "menu" }]);
  return { text: lines.join("\n"), keyboard };
}

export async function buildBrowseStudiesView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const completedLinks = await getCompletedStudyLinksForUser(user.id);
  const completedIds = completedLinks.map((item) => item.studyId);

  const studies = await prisma.study.findMany({
    where: {
      status: "ACTIVE",
      ...(completedIds.length > 0 ? { id: { notIn: completedIds } } : {}),
      AND: [
        NON_FORM_STUDY_WHERE,
        {
          OR: [
            { isPrivate: false },
            { assignedParticipants: { some: { userId: user.id } } },
          ],
        },
      ],
    },
    select: {
      id: true,
      title: true,
      category: true,
      rewardCredits: true,
      participantTarget: true,
      _count: { select: { questions: true, responses: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 25,
  });

  const open = studies
    .filter((s) => s.participantTarget === 0 || s._count.responses < s.participantTarget)
    .slice(0, 5);

  if (open.length === 0) {
    return {
      text: "<b>Open Studies</b>\nNo new studies are open for you right now. You'll get an alert when one launches.",
      keyboard: [[{ text: "Open Tinat", webAppUrl: miniAppUrl(baseUrl, "/participant/studies") }, { text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = ["<b>Open Studies</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  open.forEach((study, idx) => {
    const reward = study.rewardCredits > 0 ? `${study.rewardCredits} TC` : "Open";
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(shorten(study.title, 48))}</b>\n    ${reward} · ${study._count.questions} questions${study.category ? ` · ${escapeTelegramHtml(study.category)}` : ""}`
    );
    keyboard.push([
      {
        text: `Open #${idx + 1}: ${shorten(study.title, 20)}`,
        webAppUrl: miniAppUrl(baseUrl, `/participant/studies/${study.id}`),
      },
      {
        text: "QR",
        callbackData: `qr_study:${study.id}`,
      },
    ]);
  });

  keyboard.push([
    { text: "Browse All", webAppUrl: miniAppUrl(baseUrl, "/participant/studies") },
    { text: "Menu", callbackData: "menu" },
  ]);

  return { text: lines.join("\n"), keyboard };
}

export async function buildSavedStudiesView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const bookmarks = await prisma.studyBookmark.findMany({
    where: { userId: user.id, study: NON_FORM_STUDY_WHERE },
    select: {
      study: {
        select: { id: true, title: true, rewardCredits: true, status: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  if (bookmarks.length === 0) {
    return {
      text: "<b>Saved Studies</b>\nYou have no bookmarked studies yet.",
      keyboard: [
        [
          { text: "Browse Studies", callbackData: "browse_studies" },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const lines = ["<b>Saved Studies</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  bookmarks.forEach((b, idx) => {
    const reward = b.study.rewardCredits > 0 ? `${b.study.rewardCredits} TC` : "Open";
    lines.push(`${idx + 1}. <b>${escapeTelegramHtml(shorten(b.study.title, 48))}</b> (${reward})`);
    keyboard.push([
      {
        text: `Open #${idx + 1}: ${shorten(b.study.title, 26)}`,
        webAppUrl: miniAppUrl(baseUrl, `/participant/studies/${b.study.id}`),
      },
    ]);
  });

  keyboard.push([{ text: "Menu", callbackData: "menu" }]);
  return { text: lines.join("\n"), keyboard };
}

export async function buildSubmissionsView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const links = await getCompletedStudyLinksForUser(user.id);
  if (links.length === 0) {
    return {
      text: "<b>My Submissions</b>\nYou haven't completed any studies yet.",
      keyboard: [
        [
          { text: "Browse Studies", callbackData: "browse_studies" },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const lines = [
    `<b>My Submissions (${links.length} total)</b>`,
    ...links.slice(0, 5).map((item, idx) => {
      const dateStr = item.submittedAt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      const reward = item.study.rewardCredits > 0 ? `+${item.study.rewardCredits} TC` : "Volunteer";
      return `${idx + 1}. <b>${escapeTelegramHtml(shorten(item.study.title, 44))}</b>\n    ${dateStr} · ${reward}`;
    }),
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Full History", webAppUrl: miniAppUrl(baseUrl, "/participant/history") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildCollectorModeView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const [assigned, apps] = await Promise.all([
    prisma.studyDataCollector.findMany({
      where: { userId: user.id, study: NON_FORM_STUDY_WHERE },
      select: { study: { select: { id: true, title: true } } },
      take: 5,
    }),
    prisma.collectorApplication.findMany({
      where: { applicantId: user.id, study: NON_FORM_STUDY_WHERE },
      select: { status: true, study: { select: { title: true } } },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);

  const lines = ["<b>Field Collector Mode</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  if (assigned.length > 0) {
    lines.push("", `<b>Assigned studies (${assigned.length})</b>`);
    assigned.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${escapeTelegramHtml(shorten(item.study.title, 48))}`);
      keyboard.push([
        {
          text: `Collect: ${shorten(item.study.title, 26)}`,
          webAppUrl: miniAppUrl(baseUrl, `/collector/studies/${item.study.id}`),
        },
      ]);
    });
  } else {
    lines.push("No assigned field studies yet.");
  }

  if (apps.length > 0) {
    lines.push("", "<b>Recent applications</b>");
    apps.forEach((app) => {
      lines.push(`• ${escapeTelegramHtml(shorten(app.study.title, 40))} — <b>${app.status}</b>`);
    });
  }

  keyboard.push([
    { text: "Open Collector Hub", webAppUrl: miniAppUrl(baseUrl, "/collector/dashboard") },
    { text: "Menu", callbackData: "menu" },
  ]);

  return { text: lines.join("\n"), keyboard };
}

export async function buildAdminOverviewView(baseUrl: string): Promise<BotView> {
  const [users, researchers, participants, activeStudies, responses, pendingApps, pendingEthics] =
    await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: "RESEARCHER" } }),
      prisma.user.count({ where: { role: "PARTICIPANT" } }),
      prisma.study.count({ where: { status: "ACTIVE", ...NON_FORM_STUDY_WHERE } }),
      prisma.response.count({ where: { study: NON_FORM_STUDY_WHERE } }),
      prisma.collectorApplication.count({ where: { status: "PENDING", study: NON_FORM_STUDY_WHERE } }),
      prisma.ethicsApproval.count({ where: { status: "PENDING", study: NON_FORM_STUDY_WHERE } }),
    ]);

  return {
    text: [
      "<b>Tinat Platform Overview</b>",
      `Registered users: <b>${users}</b> (${researchers} researchers, ${participants} participants)`,
      `Active studies: <b>${activeStudies}</b>`,
      `Total study responses: <b>${responses}</b>`,
      `Pending collector apps: <b>${pendingApps}</b>`,
      `Pending ethics reviews: <b>${pendingEthics}</b>`,
    ].join("\n"),
    keyboard: [
      [
        { text: "Pending Ethics", callbackData: "admin_ethics" },
        { text: "Collector Apps", callbackData: "collector_apps" },
      ],
      [
        { text: "Open Admin", webAppUrl: miniAppUrl(baseUrl, "/admin") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildAdminStudiesView(baseUrl: string): Promise<BotView> {
  const studies = await prisma.study.findMany({
    where: { status: "ACTIVE", ...NON_FORM_STUDY_WHERE },
    select: {
      id: true,
      title: true,
      participantTarget: true,
      _count: { select: { responses: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 6,
  });

  if (studies.length === 0) {
    return {
      text: "<b>Active Studies</b>\nNo active studies right now.",
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = ["<b>Active Studies</b>"];
  const keyboard: TelegramInlineKeyboard = [];

  studies.forEach((s, idx) => {
    lines.push(
      `${idx + 1}. <b>${escapeTelegramHtml(shorten(s.title, 46))}</b>\n    ${s._count.responses}${s.participantTarget > 0 ? ` / ${s.participantTarget}` : ""} responses`
    );
    keyboard.push([
      {
        text: `${idx + 1}. ${shorten(s.title, 30)}`,
        callbackData: `study:${s.id}`,
      },
      {
        text: "QR",
        callbackData: `qr_study:${s.id}`,
      },
    ]);
  });

  keyboard.push([
    { text: "Manage Studies", webAppUrl: miniAppUrl(baseUrl, "/admin/studies") },
    { text: "Menu", callbackData: "menu" },
  ]);

  return {
    text: lines.join("\n"),
    keyboard,
  };
}

export async function buildAdminEthicsView(baseUrl: string): Promise<BotView> {
  const items = await prisma.ethicsApproval.findMany({
    where: { status: "PENDING" },
    select: {
      study: { select: { id: true, title: true } },
      committeeName: true,
    },
    orderBy: { approvalDate: "desc" },
    take: 5,
  });

  if (items.length === 0) {
    return {
      text: "<b>Pending Ethics Reviews</b>\nAll ethics submissions are reviewed.",
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    };
  }

  const lines = [
    "<b>Pending Ethics Reviews</b>",
    ...items.map(
      (item, idx) =>
        `${idx + 1}. <b>${escapeTelegramHtml(shorten(item.study.title, 44))}</b>\n    ${escapeTelegramHtml(item.committeeName)}`
    ),
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Open Ethics Board", webAppUrl: miniAppUrl(baseUrl, "/admin/ethics-board") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildLiteratureSearchView(
  query: string,
  baseUrl: string
): Promise<BotView> {
  const cleanQuery = query.trim().slice(0, 180);
  if (cleanQuery.length < 2) {
    return buildSearchPromptView(baseUrl);
  }

  try {
    const result = await searchUnifiedLiterature({
      source: "all",
      query: cleanQuery,
      limit: 5,
      page: 0,
      scholarxivApiKey: process.env.SCHOLARXIV_API_KEY,
      pubmedApiKey: process.env.PUBMED_API_KEY,
    });

    const papers = result.papers.slice(0, 5);
    if (papers.length === 0) {
      return {
        text: `<b>No results for</b> <code>${escapeTelegramHtml(cleanQuery)}</code>\nTry broader keywords.`,
        keyboard: [
          [
            { text: "Search Again", callbackData: "search_prompt" },
            { text: "Menu", callbackData: "menu" },
          ],
        ],
      };
    }

    const lines = [`<b>Results for</b> <code>${escapeTelegramHtml(cleanQuery)}</code>`, ""];
    const linkRow: TelegramInlineKeyboard = [];

    papers.forEach((paper, idx) => {
      const sourceLabel =
        paper.source === "clinicaltrials"
          ? "ClinicalTrials.gov"
          : paper.source === "pubmed"
            ? "PubMed"
            : "ScholarXiv";
      const year = paper.year ?? (paper.publishedAt ? new Date(paper.publishedAt).getUTCFullYear() : null);
      const author = paper.authorsOrSponsor || paper.authors?.[0] || "";
      lines.push(
        `${idx + 1}. <b>${escapeTelegramHtml(shorten(paper.title, 90))}</b>\n    ${sourceLabel}${year ? ` · ${year}` : ""}${author ? ` · ${escapeTelegramHtml(shorten(author, 36))}` : ""}`
      );
      const safePaperUrl = sanitizeTelegramButtonUrl(paper.paperUrl);
      if (safePaperUrl) {
        linkRow.push([
          { text: `Open #${idx + 1}: ${shorten(paper.title, 30)}`, url: safePaperUrl },
        ]);
      }
    });

    linkRow.push([
      {
        text: "More on Tinat",
        webAppUrl: miniAppUrl(baseUrl, `/researcher/literature?q=${encodeURIComponent(cleanQuery)}`),
      },
      { text: "Menu", callbackData: "menu" },
    ]);

    return { text: lines.join("\n"), keyboard: linkRow };
  } catch (error) {
    console.error("[Telegram] literature search error:", error);
    return {
      text: "Literature search is temporarily unavailable. Please try again in a moment.",
      keyboard: [
        [
          { text: "Open Literature", webAppUrl: miniAppUrl(baseUrl, `/researcher/literature?q=${encodeURIComponent(cleanQuery)}`) },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }
}

export async function buildQrHubView(user: BotUserContext): Promise<BotView> {
  const isAdmin = user.role === "ADMIN";
  const isResearcher = user.role === "RESEARCHER";

  const keyboard: TelegramInlineKeyboard = isAdmin
    ? [
        [
          { text: "Active Study QR", callbackData: "admin_studies" },
          { text: "My Form QR", callbackData: "my_forms" },
        ],
        [{ text: "Menu", callbackData: "menu" }],
      ]
    : [
        [
          {
            text: isResearcher ? "Study QR" : "Open Study QR",
            callbackData: isResearcher ? "my_studies" : "browse_studies",
          },
          { text: "Form QR", callbackData: "my_forms" },
        ],
        [
          { text: "Tinat Ask QR", callbackData: "qr_ask" },
          { text: "Ask Decks", callbackData: "ask_decks" },
        ],
        [{ text: "Menu", callbackData: "menu" }],
      ];

  return {
    text: [
      "<b>QR Codes (PNG + SVG)</b>",
      "Choose what you want to generate a printable QR code for. Both lossless <b>PNG</b> and scalable <b>SVG</b> files are sent right here in chat.",
    ].join("\n"),
    keyboard,
  };
}

export async function buildAskMenuView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const profile = await prisma.askProfile.findUnique({
    where: { userId: user.id },
    select: {
      username: true,
      displayName: true,
      _count: {
        select: {
          questions: { where: { answerText: { not: null } } },
        },
      },
    },
  });

  if (!profile) {
    return {
      text: [
        "<b>Tinat Ask</b>",
        "You haven't set up your Tinat Ask link yet. Create it on Tinat to get QR codes and shareable answer decks here.",
      ].join("\n"),
      keyboard: [
        [
          { text: "Set Up Tinat Ask", webAppUrl: miniAppUrl(baseUrl, "/ask") },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    };
  }

  const askUrl = `${baseUrl}/ask/${encodeURIComponent(profile.username)}`;
  return {
    text: [
      "<b>Tinat Ask</b>",
      `Link: <code>${escapeTelegramHtml(askUrl)}</code>`,
      `Answered questions: <b>${profile._count.questions}</b>`,
      "",
      "Get your QR code or shareable answer decks in both <b>PNG</b> and <b>SVG</b> formats.",
    ].join("\n"),
    keyboard: [
      [
        { text: "Ask QR (PNG + SVG)", callbackData: "qr_ask" },
        { text: "Ask Decks", callbackData: "ask_decks" },
      ],
      [
        { text: "Open Tinat Ask", webAppUrl: miniAppUrl(baseUrl, "/ask") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
  };
}

export async function buildAskDecksListView(user: BotUserContext, baseUrl: string): Promise<BotView> {
  const profile = await prisma.askProfile.findUnique({
    where: { userId: user.id },
    select: {
      username: true,
      questions: {
        where: { answerText: { not: null } },
        select: { id: true, questionText: true, answeredAt: true },
        orderBy: { answeredAt: "desc" },
        take: 6,
      },
    },
  });

  if (!profile) {
    return buildAskMenuView(user, baseUrl);
  }

  if (profile.questions.length === 0) {
    return {
      text: "<b>Tinat Ask Decks</b>\nAnswer a question on Tinat Ask first, then tap here to export it as PNG + SVG.",
      keyboard: [
        [
          { text: "Open Tinat Ask", webAppUrl: miniAppUrl(baseUrl, "/ask") },
          { text: "Ask Menu", callbackData: "ask_menu" },
        ],
      ],
    };
  }

  const lines = [
    "<b>Tinat Ask Decks (PNG + SVG)</b>",
    "Tap any answered question to receive both PNG and SVG deck files:",
  ];
  const keyboard: TelegramInlineKeyboard = [];

  profile.questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. ${escapeTelegramHtml(shorten(q.questionText, 64))}`);
    keyboard.push([
      {
        text: `Deck #${idx + 1}: ${shorten(q.questionText, 30)}`,
        callbackData: `ask_deck:${q.id}`,
      },
    ]);
  });

  keyboard.push([
    { text: "Ask QR", callbackData: "qr_ask" },
    { text: "Menu", callbackData: "menu" },
  ]);

  return { text: lines.join("\n"), keyboard };
}

function safeSlug(text: string, fallback: string): string {
  const slug = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  return slug || fallback;
}

export async function sendQrPairForResource(
  chatId: string,
  user: BotUserContext,
  kind: "study" | "form" | "ask",
  resourceId: string | null,
  baseUrl: string
): Promise<void> {
  let targetUrl = "";
  let title = "";
  let filePrefix = "tinat-qr";
  let backCallback = "qr_hub";

  if (kind === "ask") {
    const profile = await prisma.askProfile.findUnique({
      where: { userId: user.id },
      select: { username: true, displayName: true },
    });
    if (!profile) {
      const view = await buildAskMenuView(user, baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return;
    }
    targetUrl = `${baseUrl}/ask/${encodeURIComponent(profile.username)}`;
    title = `Tinat Ask — @${profile.username}`;
    filePrefix = `tinat-ask-${safeSlug(profile.username, "qr")}-qr`;
    backCallback = "ask_menu";
  } else if (kind === "form" && resourceId) {
    const form = await prisma.study.findFirst({
      where: { id: resourceId, ...TINAT_FORM_WHERE },
      select: { id: true, title: true, researcherId: true, status: true, isPrivate: true },
    });
    if (!form || (form.researcherId !== user.id && user.role !== "ADMIN" && (form.status !== "ACTIVE" || form.isPrivate))) {
      await sendTelegramMessage(chatId, "Form not found or you do not have access.", {
        keyboard: [[{ text: "My Forms", callbackData: "my_forms" }, { text: "Menu", callbackData: "menu" }]],
      });
      return;
    }
    targetUrl = `${baseUrl}/f/${form.id}`;
    title = form.title;
    filePrefix = `tinat-form-${safeSlug(form.title, form.id.slice(0, 8))}-qr`;
    backCallback = "my_forms";
  } else if (kind === "study" && resourceId) {
    const study = await prisma.study.findFirst({
      where: { id: resourceId, ...NON_FORM_STUDY_WHERE },
      select: {
        id: true,
        title: true,
        researcherId: true,
        status: true,
        isPrivate: true,
        assignedParticipants: { where: { userId: user.id }, select: { id: true } },
        dataCollectors: { where: { userId: user.id }, select: { id: true } },
      },
    });
    const isAllowed =
      study &&
      (study.researcherId === user.id ||
        user.role === "ADMIN" ||
        (study.status === "ACTIVE" &&
          (!study.isPrivate ||
            study.assignedParticipants.length > 0 ||
            study.dataCollectors.length > 0)));
    if (!study || !isAllowed) {
      await sendTelegramMessage(chatId, "Study not found or you do not have access.", {
        keyboard: [[{ text: "Menu", callbackData: "menu" }]],
      });
      return;
    }
    targetUrl = `${baseUrl}/participant/studies/${study.id}`;
    title = study.title;
    filePrefix = `tinat-study-${safeSlug(study.title, study.id.slice(0, 8))}-qr`;
    backCallback =
      user.role === "RESEARCHER" || user.role === "ADMIN"
        ? `study:${study.id}`
        : "browse_studies";
  } else {
    const view = await buildQrHubView(user);
    await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
    return;
  }

  try {
    const { png, svg } = await generateQrBuffers(targetUrl);
    await sendTelegramDocument(chatId, png, `${filePrefix}.png`, "image/png", {
      captionHtml: `<b>${escapeTelegramHtml(shorten(title, 80))}</b>\nQR Code (PNG) — <code>${escapeTelegramHtml(targetUrl)}</code>`,
    });
    await sendTelegramDocument(chatId, svg, `${filePrefix}.svg`, "image/svg+xml", {
      captionHtml: `QR Code (SVG vector) — scalable for posters &amp; print.`,
      keyboard: [
        [
          { text: "Back", callbackData: backCallback },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    });
  } catch (error) {
    console.error("[Telegram] QR generation error:", error);
    await sendTelegramMessage(chatId, "Could not generate the QR code right now. Please try again.", {
      keyboard: [[{ text: "Menu", callbackData: "menu" }]],
    });
  }
}

export async function sendAskDeckPair(
  chatId: string,
  user: BotUserContext,
  questionId: string,
  baseUrl: string
): Promise<void> {
  const question = await prisma.askQuestion.findUnique({
    where: { id: questionId },
    select: {
      id: true,
      questionText: true,
      answerText: true,
      isPublic: true,
      profile: {
        select: {
          userId: true,
          username: true,
          displayName: true,
          theme: true,
        },
      },
    },
  });

  if (
    !question ||
    !question.answerText?.trim() ||
    (question.profile.userId !== user.id && user.role !== "ADMIN" && !question.isPublic)
  ) {
    await sendTelegramMessage(chatId, "Answered question not found or you do not have access.", {
      keyboard: [[{ text: "Ask Decks", callbackData: "ask_decks" }, { text: "Menu", callbackData: "menu" }]],
    });
    return;
  }

  const deckInput = {
    questionText: question.questionText,
    answerText: question.answerText,
    displayName: question.profile.displayName || question.profile.username,
    username: question.profile.username,
    theme: question.profile.theme,
  };
  const filePrefix = `tinat-ask-${safeSlug(question.profile.username, "deck")}-${question.id.slice(0, 6)}`;

  try {
    const [png, svg] = await Promise.all([
      renderAskDeckPng(deckInput),
      Promise.resolve(buildAskDeckSvg(deckInput)),
    ]);

    await sendTelegramDocument(chatId, png, `${filePrefix}.png`, "image/png", {
      captionHtml: `<b>Tinat Ask Deck (PNG)</b>\n@${escapeTelegramHtml(question.profile.username)} — <code>${escapeTelegramHtml(baseUrl)}/ask/${escapeTelegramHtml(question.profile.username)}</code>`,
    });
    await sendTelegramDocument(chatId, svg, `${filePrefix}.svg`, "image/svg+xml", {
      captionHtml: `Tinat Ask Deck (SVG vector) — scalable &amp; print-ready.`,
      keyboard: [
        [
          { text: "More Decks", callbackData: "ask_decks" },
          { text: "Menu", callbackData: "menu" },
        ],
      ],
    });
  } catch (error) {
    console.error("[Telegram] Ask deck generation error:", error);
    await sendTelegramMessage(chatId, "Could not render the Ask deck right now. Please try again.", {
      keyboard: [[{ text: "Ask Decks", callbackData: "ask_decks" }, { text: "Menu", callbackData: "menu" }]],
    });
  }
}
