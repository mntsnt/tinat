import { prisma } from "./prisma";
import { NON_FORM_STUDY_WHERE, TINAT_FORM_WHERE } from "./forms/classification";
import { getCompletedStudyLinksForUser } from "./identity/linkService";
import { searchUnifiedLiterature } from "./literatureSearch";
import {
  escapeTelegramHtml,
  type TelegramInlineKeyboard,
} from "./telegram";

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
        { text: "Wallet", callbackData: "wallet" },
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
        { text: "Search Papers", callbackData: "search_prompt" },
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
      { text: "Search Papers", callbackData: "search_prompt" },
    ],
    [
      { text: "Open Tinat", webAppUrl: miniAppUrl(baseUrl, "/participant") },
      { text: "Help", callbackData: "help" },
    ],
  ];
}

export function buildHomeMenuView(user: BotUserContext, baseUrl: string): BotView {
  const firstName = user.name.trim().split(/\s+/)[0] || user.name;
  const lines = [
    `Hello, <b>${escapeTelegramHtml(firstName)}</b>.`,
    "",
    user.role === "RESEARCHER"
      ? "Tap a button below to check your studies, reviews, or pace. Send any research topic to search PubMed, ScholarXiv &amp; ClinicalTrials.gov without leaving chat."
      : user.role === "ADMIN"
        ? "Tap a button below for platform metrics, pending ethics, or collector applications."
        : "Tap a button below to browse studies, check submissions, or view credits. Send any health topic to search research papers right here.",
    "",
    "<b>Try searching</b>",
    "<code>sleep quality medical students</code>",
    "<code>malaria vaccine ethiopia</code>",
    "",
    "Your account is connected.",
  ];
  return {
    text: lines.join("\n"),
    keyboard: buildMenuKeyboard(user.role, baseUrl),
  };
}

export function buildHelpView(role: string): BotView {
  const lines = [
    "<b>Tinat Bot Commands</b>",
    "/menu — Interactive button menu",
    "/open — Launch Tinat Mini App",
    "/search <i>topic</i> — Search PubMed, ScholarXiv &amp; ClinicalTrials.gov",
    "/status — Quick summary &amp; activity",
    "/studies — View studies",
    "/wallet — Tinat Credits balance",
    "/unlink — Disconnect this Telegram account",
    "/help — Show this guide",
    "",
    "<i>Tip:</i> You can also send plain text directly to search literature.",
  ];
  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Menu", callbackData: "menu" },
        { text: role === "RESEARCHER" ? "My Studies" : "Browse Studies", callbackData: role === "RESEARCHER" ? "my_studies" : "browse_studies" },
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
    const [activeCount, totalResponses, recentResponses, pendingApps, recentComments] =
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
        prisma.studyComment.count({
          where: {
            userId: { not: user.id },
            createdAt: { gte: sevenDaysAgo },
            study: { researcherId: user.id, ...NON_FORM_STUDY_WHERE },
          },
        }),
      ]);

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
      `New comments (7d): <b>${recentComments}</b>`,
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
    prisma.studyDataCollector.count({ where: { userId: user.id } }),
    prisma.collectorApplication.count({ where: { applicantId: user.id, status: "PENDING" } }),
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

  const lines = [
    "<b>My Forms</b>",
    ...forms.map(
      (form, idx) =>
        `${idx + 1}. <b>${escapeTelegramHtml(shorten(form.title, 48))}</b>\n    ${form.status} · ${form._count.responses} responses`
    ),
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Open Forms", webAppUrl: miniAppUrl(baseUrl, "/forms") },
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
      `${idx + 1}. <b>${escapeTelegramHtml(c.user.name)}</b> on <i>${escapeTelegramHtml(shorten(c.study.title, 36))}</i>\n    &ldquo;${escapeTelegramHtml(shorten(c.text, 90))}&rdquo;`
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
  const completedIds = new Set(completedLinks.map((item) => item.studyId));

  const studies = await prisma.study.findMany({
    where: {
      status: "ACTIVE",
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
    take: 12,
  });

  const open = studies
    .filter(
      (s) =>
        !completedIds.has(s.id) &&
        (s.participantTarget === 0 || s._count.responses < s.participantTarget)
    )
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
        text: `Participate #${idx + 1}: ${shorten(study.title, 24)}`,
        webAppUrl: miniAppUrl(baseUrl, `/participant/studies/${study.id}`),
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
      prisma.collectorApplication.count({ where: { status: "PENDING" } }),
      prisma.ethicsApproval.count({ where: { status: "PENDING" } }),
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

  const lines = [
    "<b>Active Studies</b>",
    ...studies.map(
      (s, idx) =>
        `${idx + 1}. <b>${escapeTelegramHtml(shorten(s.title, 46))}</b>\n    ${s._count.responses}${s.participantTarget > 0 ? ` / ${s.participantTarget}` : ""} responses`
    ),
  ];

  return {
    text: lines.join("\n"),
    keyboard: [
      [
        { text: "Manage Studies", webAppUrl: miniAppUrl(baseUrl, "/admin/studies") },
        { text: "Menu", callbackData: "menu" },
      ],
    ],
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
      if (paper.paperUrl) {
        linkRow.push([
          { text: `Open #${idx + 1}: ${shorten(paper.title, 30)}`, url: paper.paperUrl },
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
