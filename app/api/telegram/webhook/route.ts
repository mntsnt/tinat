import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  answerTelegramCallbackQuery,
  editTelegramMessage,
  escapeTelegramHtml,
  getAppBaseUrl,
  sendTelegramChatAction,
  sendTelegramMessage,
  sendTelegramPhotoUrl,
  verifyTelegramWebhookSecret,
} from "@/lib/telegram";
import {
  buildAdminEthicsView,
  buildAdminOverviewView,
  buildAdminStudiesView,
  buildAskDecksListView,
  buildAskMenuView,
  buildBrowseStudiesView,
  buildCollectorAppsView,
  buildCollectorModeView,
  buildCommentsView,
  buildFormDetailView,
  buildHelpView,
  buildHomeMenuView,
  buildLiteratureSearchView,
  buildMyFormsView,
  buildMyStudiesView,
  buildQrHubView,
  buildSavedStudiesView,
  buildSearchPromptView,
  buildStatusView,
  buildStudyDetailView,
  buildStudyExportMenuView,
  buildSubmissionsView,
  buildWalletView,
  sendAskDeckPair,
  sendQrPairForResource,
  type BotUserContext,
  type BotView,
} from "@/lib/telegramBotViews";
import {
  sendFormExportToTelegram,
  sendStudyExportToTelegram,
} from "@/lib/telegramExports";

export const dynamic = "force-dynamic";

type TelegramUpdate = {
  message?: {
    text?: string;
    message_id?: number;
    chat?: {
      id: number;
      type?: string;
    };
    from?: {
      id: number;
      username?: string;
      first_name?: string;
    };
  };
  callback_query?: {
    id: string;
    data?: string;
    from?: {
      id: number;
      username?: string;
    };
    message?: {
      message_id: number;
      photo?: unknown[];
      chat?: {
        id: number;
        type?: string;
      };
    };
  };
};

async function findLinkedUser(chatId: string): Promise<BotUserContext | null> {
  const connection = await prisma.telegramConnection.findUnique({
    where: { chatId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          wallet: {
            select: {
              balance: true,
              pendingBalance: true,
              totalEarned: true,
              totalWithdrawn: true,
            },
          },
        },
      },
    },
  });
  return connection?.user ?? null;
}

async function sendHomeMenu(
  chatId: string,
  user: BotUserContext,
  baseUrl: string
): Promise<void> {
  const view = buildHomeMenuView(user, baseUrl);
  if (baseUrl.startsWith("https://")) {
    const sent = await sendTelegramPhotoUrl(chatId, `${baseUrl}/og-image.jpg`, view.text, {
      keyboard: view.keyboard,
    });
    if (sent) return;
  }
  await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
}

async function resolveCallbackView(
  data: string,
  user: BotUserContext,
  baseUrl: string
): Promise<BotView | null> {
  const isResearcher = user.role === "RESEARCHER";
  const isAdmin = user.role === "ADMIN";
  const isParticipant = user.role === "PARTICIPANT" || user.role === "DATA_COLLECTOR";

  if (data === "menu") return buildHomeMenuView(user, baseUrl);
  if (data === "help") return buildHelpView(user.role);
  if (data === "status") return buildStatusView(user, baseUrl);
  if (data === "qr_hub") return buildQrHubView(user);

  // Shared Researcher & Participant tools (Tinat Forms + Tinat Ask)
  if (isResearcher || isParticipant) {
    if (data === "my_forms") return buildMyFormsView(user, baseUrl);
    if (data.startsWith("form:")) {
      const formId = data.slice("form:".length).trim();
      if (!formId) return null;
      return buildFormDetailView(user, formId, baseUrl);
    }
    if (data === "ask_menu") return buildAskMenuView(user, baseUrl);
    if (data === "ask_decks") return buildAskDecksListView(user, baseUrl);
  }

  // Researcher-only features
  if (isResearcher) {
    if (data === "search_prompt") return buildSearchPromptView(baseUrl);
    if (data === "my_studies") return buildMyStudiesView(user, baseUrl);
    if (data === "comments") return buildCommentsView(user, baseUrl);
    if (data === "collector_apps") return buildCollectorAppsView(user, baseUrl);
    if (data.startsWith("study:")) {
      const studyId = data.slice("study:".length).trim();
      if (!studyId) return null;
      return buildStudyDetailView(user, studyId, baseUrl);
    }
    if (data.startsWith("export_study:")) {
      const studyId = data.slice("export_study:".length).trim();
      if (!studyId) return null;
      return buildStudyExportMenuView(user, studyId);
    }
  }

  // Participant-only features
  if (isParticipant) {
    if (data === "browse_studies") return buildBrowseStudiesView(user, baseUrl);
    if (data === "saved_studies") return buildSavedStudiesView(user, baseUrl);
    if (data === "submissions") return buildSubmissionsView(user, baseUrl);
    if (data === "collector_mode") return buildCollectorModeView(user, baseUrl);
    if (data === "wallet") return buildWalletView(user, baseUrl);
  }

  // Admin-only features
  if (isAdmin) {
    if (data === "admin_overview") return buildAdminOverviewView(baseUrl);
    if (data === "admin_studies") return buildAdminStudiesView(baseUrl);
    if (data === "admin_ethics") return buildAdminEthicsView(baseUrl);
    if (data === "collector_apps") return buildCollectorAppsView(user, baseUrl);
    if (data === "my_forms") return buildMyFormsView(user, baseUrl);
    if (data.startsWith("form:")) {
      const formId = data.slice("form:".length).trim();
      if (!formId) return null;
      return buildFormDetailView(user, formId, baseUrl);
    }
    if (data.startsWith("study:")) {
      const studyId = data.slice("study:".length).trim();
      if (!studyId) return null;
      return buildStudyDetailView(user, studyId, baseUrl);
    }
    if (data.startsWith("export_study:")) {
      const studyId = data.slice("export_study:".length).trim();
      if (!studyId) return null;
      return buildStudyExportMenuView(user, studyId);
    }
  }

  return null;
}

export async function POST(request: Request) {
  if (!verifyTelegramWebhookSecret(request.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const baseUrl = getAppBaseUrl();

  try {
    // ── Handle Interactive Inline Button Presses ──────────────────────────────
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = cq.message?.chat?.id ? String(cq.message.chat.id) : "";
      const messageId = cq.message?.message_id;
      const isPhotoMessage = Boolean(cq.message?.photo && cq.message.photo.length > 0);
      const data = cq.data?.trim() || "";

      await answerTelegramCallbackQuery(cq.id);

      if (!chatId || (cq.message?.chat?.type && cq.message.chat.type !== "private")) {
        return NextResponse.json({ ok: true });
      }

      const user = await findLinkedUser(chatId);
      if (!user) {
        await sendTelegramMessage(
          chatId,
          "Your Telegram account is not linked to Tinat yet.\nOpen <b>Settings → Apps → Connect Telegram</b> on tinat.et to link it.",
          { button: { text: "Open Tinat", url: baseUrl } }
        );
        return NextResponse.json({ ok: true });
      }

      if (data === "menu") {
        await sendHomeMenu(chatId, user, baseUrl);
        return NextResponse.json({ ok: true });
      }

      if (data === "qr_ask" && (user.role === "RESEARCHER" || user.role === "PARTICIPANT" || user.role === "DATA_COLLECTOR")) {
        void sendTelegramChatAction(chatId, "upload_document");
        await sendQrPairForResource(chatId, user, "ask", null, baseUrl);
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("qr_study:")) {
        const studyId = data.slice("qr_study:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendQrPairForResource(chatId, user, "study", studyId, baseUrl);
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("qr_form:")) {
        const formId = data.slice("qr_form:".length).trim();
        if (!formId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendQrPairForResource(chatId, user, "form", formId, baseUrl);
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("ask_deck:") && (user.role === "RESEARCHER" || user.role === "PARTICIPANT" || user.role === "DATA_COLLECTOR")) {
        const questionId = data.slice("ask_deck:".length).trim();
        if (!questionId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendAskDeckPair(chatId, user, questionId, baseUrl);
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_form_csv:")) {
        const formId = data.slice("exp_form_csv:".length).trim();
        if (!formId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendFormExportToTelegram(chatId, user, formId, "csv");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_form_xlsx:")) {
        const formId = data.slice("exp_form_xlsx:".length).trim();
        if (!formId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendFormExportToTelegram(chatId, user, formId, "xlsx");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_study_csv:")) {
        const studyId = data.slice("exp_study_csv:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendStudyExportToTelegram(chatId, user, studyId, "csv");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_study_xlsx:")) {
        const studyId = data.slice("exp_study_xlsx:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendStudyExportToTelegram(chatId, user, studyId, "xlsx");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_study_spss:")) {
        const studyId = data.slice("exp_study_spss:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendStudyExportToTelegram(chatId, user, studyId, "spss");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_study_r:")) {
        const studyId = data.slice("exp_study_r:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendStudyExportToTelegram(chatId, user, studyId, "r");
        return NextResponse.json({ ok: true });
      }
      if (data.startsWith("exp_study_stata:")) {
        const studyId = data.slice("exp_study_stata:".length).trim();
        if (!studyId) return NextResponse.json({ ok: true });
        void sendTelegramChatAction(chatId, "upload_document");
        await sendStudyExportToTelegram(chatId, user, studyId, "stata");
        return NextResponse.json({ ok: true });
      }

      const view = await resolveCallbackView(data, user, baseUrl);
      if (!view) return NextResponse.json({ ok: true });

      // Keep the branded /menu photo card untouched; edit in place for text sub-menus
      if (!isPhotoMessage && typeof messageId === "number") {
        const edited = await editTelegramMessage(chatId, messageId, view.text, {
          keyboard: view.keyboard,
        });
        if (edited) return NextResponse.json({ ok: true });
      }

      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    // ── Handle Text Commands & Plain-Text Literature Search ───────────────────
    const message = update.message;
    if (!message?.chat?.id || typeof message.text !== "string") {
      return NextResponse.json({ ok: true });
    }

    if (message.chat.type && message.chat.type !== "private") {
      return NextResponse.json({ ok: true });
    }

    const chatId = String(message.chat.id);
    const telegramUsername = message.from?.username?.trim() || null;
    const trimmed = message.text.trim();
    const isCommand = trimmed.startsWith("/");
    const [rawCommand, ...args] = trimmed.split(/\s+/);
    const command = isCommand ? rawCommand.toLowerCase().split("@")[0] : "";

    if (command === "/start") {
      const token = args[0]?.trim();
      if (!token) {
        const alreadyLinked = await findLinkedUser(chatId);
        if (alreadyLinked) {
          await sendHomeMenu(chatId, alreadyLinked, baseUrl);
        } else {
          await sendTelegramMessage(
            chatId,
            "Welcome to <b>Tinat</b>.\n\nTo receive study, collector, and reply alerts and browse directly from Telegram, open <b>Settings → Apps → Connect Telegram</b> on tinat.et.",
            { button: { text: "Open Tinat", url: baseUrl } }
          );
        }
        return NextResponse.json({ ok: true });
      }

      if (!/^[0-9a-f]{32}$/i.test(token)) {
        await sendTelegramMessage(
          chatId,
          "This connect link is invalid or expired. Please generate a fresh link from <b>Settings → Apps</b> on tinat.et."
        );
        return NextResponse.json({ ok: true });
      }

      const linkToken = await prisma.telegramLinkToken.findUnique({
        where: { token },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              role: true,
              wallet: {
                select: {
                  balance: true,
                  pendingBalance: true,
                  totalEarned: true,
                  totalWithdrawn: true,
                },
              },
            },
          },
        },
      });

      if (!linkToken || linkToken.usedAt || linkToken.expiresAt.getTime() < Date.now()) {
        await sendTelegramMessage(
          chatId,
          "This connect link has expired or was already used. Please generate a fresh link from <b>Settings → Apps</b> on tinat.et."
        );
        return NextResponse.json({ ok: true });
      }

      const linkedOk = await prisma.$transaction(async (tx) => {
        const consumed = await tx.telegramLinkToken.updateMany({
          where: {
            id: linkToken.id,
            usedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { usedAt: new Date() },
        });
        if (consumed.count !== 1) return false;

        await tx.telegramConnection.deleteMany({
          where: {
            chatId,
            userId: { not: linkToken.userId },
          },
        });
        await tx.telegramConnection.upsert({
          where: { userId: linkToken.userId },
          create: {
            userId: linkToken.userId,
            chatId,
            username: telegramUsername,
          },
          update: {
            chatId,
            username: telegramUsername,
            linkedAt: new Date(),
          },
        });
        return true;
      });

      if (!linkedOk) {
        await sendTelegramMessage(
          chatId,
          "This connect link has expired or was already used. Please generate a fresh link from <b>Settings → Apps</b> on tinat.et."
        );
        return NextResponse.json({ ok: true });
      }

      await sendTelegramMessage(
        chatId,
        `Connected to <b>${escapeTelegramHtml(linkToken.user.name)}</b>.`
      );
      await sendHomeMenu(chatId, linkToken.user, baseUrl);
      return NextResponse.json({ ok: true });
    }

    const user = await findLinkedUser(chatId);
    if (!user) {
      await sendTelegramMessage(
        chatId,
        "Your Telegram account is not linked to Tinat yet.\nOpen <b>Settings → Apps → Connect Telegram</b> on tinat.et to link it.",
        { button: { text: "Open Tinat", url: baseUrl } }
      );
      return NextResponse.json({ ok: true });
    }

    if (command === "/menu") {
      await sendHomeMenu(chatId, user, baseUrl);
      return NextResponse.json({ ok: true });
    }

    if (command === "/qr") {
      const view = await buildQrHubView(user);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/ask") {
      if (user.role === "ADMIN") {
        await sendHomeMenu(chatId, user, baseUrl);
        return NextResponse.json({ ok: true });
      }
      const view = await buildAskMenuView(user, baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/help") {
      const view = buildHelpView(user.role);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/unlink") {
      await prisma.$transaction([
        prisma.telegramConnection.deleteMany({
          where: { userId: user.id },
        }),
        prisma.telegramLinkToken.deleteMany({
          where: { userId: user.id },
        }),
      ]);
      await sendTelegramMessage(
        chatId,
        "Your Telegram account has been disconnected from Tinat. You can reconnect anytime in <b>Settings → Apps</b>."
      );
      return NextResponse.json({ ok: true });
    }

    if (command === "/open") {
      const target =
        user.role === "RESEARCHER"
          ? "/researcher"
          : user.role === "ADMIN"
            ? "/admin"
            : "/participant/studies";
      await sendTelegramMessage(chatId, "Tap below to open <b>Tinat</b> right inside Telegram.", {
        keyboard: [
          [
            { text: "Open Tinat App", webAppUrl: `${baseUrl}/tg?next=${encodeURIComponent(target)}` },
            { text: "Menu", callbackData: "menu" },
          ],
        ],
      });
      return NextResponse.json({ ok: true });
    }

    if (command === "/wallet") {
      if (user.role !== "PARTICIPANT" && user.role !== "DATA_COLLECTOR") {
        await sendTelegramMessage(
          chatId,
          "The Tinat Credits wallet is available on Participant accounts. Use <b>/studies</b> to view your studies.",
          { keyboard: [[{ text: "Menu", callbackData: "menu" }]] }
        );
        return NextResponse.json({ ok: true });
      }
      const view = buildWalletView(user, baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/studies") {
      const view =
        user.role === "RESEARCHER"
          ? await buildMyStudiesView(user, baseUrl)
          : user.role === "ADMIN"
            ? await buildAdminStudiesView(baseUrl)
            : await buildBrowseStudiesView(user, baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/status") {
      const view = await buildStatusView(user, baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (command === "/search") {
      if (user.role !== "RESEARCHER") {
        await sendHomeMenu(chatId, user, baseUrl);
        return NextResponse.json({ ok: true });
      }
      const query = args.join(" ").trim();
      if (query) void sendTelegramChatAction(chatId, "typing");
      const view = query
        ? await buildLiteratureSearchView(query, baseUrl)
        : buildSearchPromptView(baseUrl);
      await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
      return NextResponse.json({ ok: true });
    }

    if (!isCommand && trimmed.length >= 2) {
      if (user.role === "RESEARCHER") {
        void sendTelegramChatAction(chatId, "typing");
        const view = await buildLiteratureSearchView(trimmed, baseUrl);
        await sendTelegramMessage(chatId, view.text, { keyboard: view.keyboard });
        return NextResponse.json({ ok: true });
      }
      await sendHomeMenu(chatId, user, baseUrl);
      return NextResponse.json({ ok: true });
    }

    await sendHomeMenu(chatId, user, baseUrl);
  } catch (error) {
    console.error("[Telegram] webhook error:", error);
  }

  return NextResponse.json({ ok: true });
}
