"use client";

import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import Link from "next/link";
import { TinatLogo } from "../components/ui/TinatLogo";
import { AIRequestProgress } from "@/app/components/ui/AIRequestProgress";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Database,
  Layers,
  Loader2,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { AIChatMessage } from "@/lib/ai/providers";
import { AVAILABLE_MODELS, getAIModel, type AIModelId } from "@/lib/ai/models";
import { ArtifactRenderer } from "./components/ArtifactRenderer";

type ChatMessageItem = {
  id?: string;
  role: AIChatMessage["role"];
  content: string;
};

type ConversationSummary = {
  id: string;
  title: string | null;
  provider: string;
  model: string | null;
  updatedAt: string;
};

type StoredMessage = {
  id: string;
  role: string;
  content: string;
  createdAt: string;
};

type ConversationDetails = ConversationSummary & {
  studyId: string | null;
  messages: StoredMessage[];
};

type StudyOption = {
  id: string;
  title: string;
};

const DEFAULT_MODEL = AVAILABLE_MODELS[0].id;

function errorMessage(data: { error?: string }, fallback: string) {
  return data.error || fallback;
}

function displayTitle(title: string | null) {
  return title?.trim() || "New chat";
}

export default function AIChatPage() {
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [studies, setStudies] = useState<StudyOption[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState<AIModelId>(DEFAULT_MODEL);
  const [selectedStudyId, setSelectedStudyId] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isSidebarOpen, setSidebarOpen] = useState(false); // Mobile drawer
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [deletingConversationId, setDeletingConversationId] = useState<string | null>(null);
  const [isDeletingConversation, setIsDeletingConversation] = useState(false);
  const [showDeleteActiveConfirm, setShowDeleteActiveConfirm] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/ai/conversations");
    const data = (await response.json()) as {
      conversations?: ConversationSummary[];
      error?: string;
    };
    if (!response.ok) {
      throw new Error(errorMessage(data, "Could not load your chat history."));
    }
    setConversations(data.conversations || []);
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadInitialData() {
      setIsLoading(true);
      try {
        const [conversationResponse, studyResponse] = await Promise.all([
          fetch("/api/ai/conversations"),
          fetch("/api/auth/studies"),
        ]);
        const [conversationData, studyData] = (await Promise.all([
          conversationResponse.json(),
          studyResponse.json(),
        ])) as [
          { conversations?: ConversationSummary[]; error?: string },
          { studies?: StudyOption[]; error?: string },
        ];

        if (!conversationResponse.ok) {
          throw new Error(errorMessage(conversationData, "Could not load your chat history."));
        }
        if (!studyResponse.ok) {
          throw new Error(errorMessage(studyData, "Could not load your studies."));
        }
        if (!isMounted) return;

        setConversations(conversationData.conversations || []);
        const availableStudies = studyData.studies || [];
        setStudies(availableStudies);
        if (availableStudies.length > 0) {
          setSelectedStudyId(availableStudies[0].id);
        }
      } catch (loadError) {
        if (isMounted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load Tinat AI.");
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadInitialData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Smooth auto-scroll on new messages (avoid competing smooth animations during live token streaming)
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: isGenerating ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isGenerating]);

  const startNewChat = useCallback(() => {
    if (isGenerating) return;
    setActiveConversationId("");
    setMessages([]);
    setError("");
    setDeletingConversationId(null);
    setShowDeleteActiveConfirm(false);
    setSidebarOpen(false);
    inputRef.current?.focus();
  }, [isGenerating]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n" && !isEditing) {
        event.preventDefault();
        startNewChat();
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [startNewChat]);

  const openConversation = async (conversationId: string) => {
    if (isGenerating || isLoadingConversation || conversationId === activeConversationId) {
      setSidebarOpen(false);
      return;
    }

    setIsLoadingConversation(true);
    setError("");
    setDeletingConversationId(null);
    setShowDeleteActiveConfirm(false);
    try {
      const response = await fetch(`/api/ai/conversations/${conversationId}`);
      const data = (await response.json()) as {
        conversation?: ConversationDetails;
        error?: string;
      };
      if (!response.ok || !data.conversation) {
        throw new Error(errorMessage(data, "Could not open this chat."));
      }

      const conversation = data.conversation;
      setActiveConversationId(conversation.id);
      setMessages(
        conversation.messages
          .filter((message) => message.role === "USER" || message.role === "ASSISTANT")
          .map((message) => ({
            id: message.id,
            role: message.role.toLowerCase() as AIChatMessage["role"],
            content: message.content,
          })),
      );
      setSelectedStudyId(conversation.studyId || "");
      setSelectedModel(getAIModel(conversation.model)?.id || DEFAULT_MODEL);
      setSidebarOpen(false);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not open this chat.");
    } finally {
      setIsLoadingConversation(false);
    }
  };

  const saveChatSettings = async (studyId: string, model: AIModelId) => {
    if (activeConversationId) {
      setIsSavingSettings(true);
      setError("");
      try {
        const response = await fetch(`/api/ai/conversations/${activeConversationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studyId: studyId || null,
            model,
          }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(errorMessage(data, "Could not save chat settings."));
        }
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : "Could not save chat settings.");
        return;
      } finally {
        setIsSavingSettings(false);
      }
    }
    setSelectedStudyId(studyId);
    setSelectedModel(model);
  };

  const handleSend = async (message = input) => {
    const content = message.trim();
    if (!content || isGenerating || isLoadingConversation || isSavingSettings) return;

    setError("");
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    setMessages((previous) => [...previous, { role: "user", content }]);
    setIsGenerating(true);

    try {
      let conversationId = activeConversationId;
      if (!conversationId) {
        const title = content.length > 56 ? `${content.slice(0, 53).trimEnd()}...` : content;
        const createResponse = await fetch("/api/ai/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            studyId: selectedStudyId || null,
            model: selectedModel,
          }),
        });
        const createData = (await createResponse.json()) as {
          conversation?: ConversationSummary;
          error?: string;
        };
        if (!createResponse.ok || !createData.conversation) {
          throw new Error(errorMessage(createData, "Could not create a new chat."));
        }

        conversationId = createData.conversation.id;
        setActiveConversationId(conversationId);
        setConversations((previous) => [createData.conversation!, ...previous]);
      }

      const response = await fetch(`/api/ai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({ content }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (response.ok && contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedContent = "";
        let finalDone: {
          message?: StoredMessage;
          userMessage?: StoredMessage;
        } | null = null;
        let streamErrorMsg: string | null = null;

        const processEventBlock = (block: string) => {
          const lines = block.split(/\r?\n/);
          let eventName = "message";
          const dataLines: string[] = [];
          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length === 0) return;

          let parsed: any = null;
          try {
            parsed = JSON.parse(dataLines.join("\n"));
          } catch {
            return;
          }

          if (eventName === "meta" && parsed?.userMessage) {
            setMessages((previous) => {
              const updated = [...previous];
              const idx = updated.findLastIndex((m) => m.role === "user" && !m.id);
              if (idx >= 0) {
                updated[idx] = { ...updated[idx], id: parsed.userMessage.id };
              }
              return updated;
            });
          } else if (eventName === "delta" && typeof parsed?.text === "string") {
            streamedContent += parsed.text;
            const currentText = streamedContent;
            setMessages((previous) => {
              const updated = [...previous];
              const streamingIdx = updated.findIndex((m) => m.id === "streaming-assistant");
              if (streamingIdx >= 0) {
                updated[streamingIdx] = {
                  ...updated[streamingIdx],
                  content: currentText,
                };
              } else {
                updated.push({
                  id: "streaming-assistant",
                  role: "assistant",
                  content: currentText,
                });
              }
              return updated;
            });
          } else if (eventName === "done") {
            finalDone = parsed;
          } else if (eventName === "error") {
            streamErrorMsg =
              typeof parsed?.error === "string"
                ? parsed.error
                : "Tinat AI could not respond. Please try again.";
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() ?? "";
          for (const block of blocks) {
            if (block.trim()) processEventBlock(block);
          }
        }
        if (buffer.trim()) {
          processEventBlock(buffer);
        }

        if (streamErrorMsg) {
          setMessages((previous) =>
            previous.filter((m) => m.id !== "streaming-assistant")
          );
          throw new Error(streamErrorMsg);
        }

        const donePayload = finalDone as {
          message?: StoredMessage;
          userMessage?: StoredMessage;
        } | null;

        if (!donePayload?.message) {
          setMessages((previous) =>
            previous.filter((m) => m.id !== "streaming-assistant")
          );
          throw new Error("Tinat AI could not respond. Please try again.");
        }

        setMessages((previous) => {
          const updated = previous.filter((m) => m.id !== "streaming-assistant");
          if (donePayload.userMessage) {
            const idx = updated.findLastIndex((m) => m.role === "user" && !m.id);
            if (idx >= 0) {
              updated[idx] = { ...updated[idx], id: donePayload.userMessage.id };
            }
          }
          return [
            ...updated,
            {
              id: donePayload.message!.id,
              role: "assistant",
              content: donePayload.message!.content,
            },
          ];
        });
      } else {
        const data = (await response.json()) as {
          message?: StoredMessage;
          userMessage?: StoredMessage;
          error?: string;
        };
        if (!response.ok || !data.message) {
          throw new Error(errorMessage(data, "Tinat AI could not respond. Please try again."));
        }

        setMessages((previous) => {
          const updated = [...previous];
          if (data.userMessage && updated.length > 0) {
            const lastIdx = updated.length - 1;
            if (updated[lastIdx].role === "user" && !updated[lastIdx].id) {
              updated[lastIdx] = { ...updated[lastIdx], id: data.userMessage.id };
            }
          }
          return [
            ...updated,
            { id: data.message!.id, role: "assistant", content: data.message!.content },
          ];
        });
      }

      const nowIso = new Date().toISOString();
      setConversations((previous) => {
        const existing = previous.find((c) => c.id === conversationId);
        if (!existing) return previous;
        return [
          { ...existing, updatedAt: nowIso },
          ...previous.filter((c) => c.id !== conversationId),
        ];
      });
      void loadConversations().catch(() => {});
    } catch (sendError) {
      setMessages((previous) =>
        previous.filter((m) => m.id !== "streaming-assistant")
      );
      setError(sendError instanceof Error ? sendError.message : "Tinat AI could not respond.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteConversation = async (conversationId: string, event?: React.MouseEvent) => {
    if (event) {
      event.stopPropagation();
      event.preventDefault();
    }
    if (isDeletingConversation) return;

    setIsDeletingConversation(true);
    setError("");

    try {
      const response = await fetch(`/api/ai/conversations/${conversationId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string; success?: boolean };

      if (!response.ok) {
        throw new Error(errorMessage(data, "Could not delete conversation."));
      }

      setConversations((previous) => previous.filter((item) => item.id !== conversationId));
      setDeletingConversationId(null);
      setShowDeleteActiveConfirm(false);

      if (activeConversationId === conversationId) {
        startNewChat();
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete conversation.");
    } finally {
      setIsDeletingConversation(false);
    }
  };

  const handleDeleteMessage = async (messageId: string | undefined, index: number) => {
    if (isGenerating || (messageId && deletingMessageId === messageId)) return;

    if (!messageId || !activeConversationId) {
      setMessages((previous) => previous.filter((_, i) => i !== index));
      return;
    }

    setDeletingMessageId(messageId);
    setError("");

    try {
      const response = await fetch(
        `/api/ai/conversations/${activeConversationId}/messages?messageId=${encodeURIComponent(messageId)}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as { error?: string; success?: boolean };

      if (!response.ok) {
        throw new Error(errorMessage(data, "Could not delete message."));
      }

      setMessages((previous) => previous.filter((_, i) => i !== index));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete message.");
    } finally {
      setDeletingMessageId(null);
    }
  };

  const handleCopyMessage = (content: string, index: number) => {
    navigator.clipboard.writeText(content);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const selectedStudyTitle =
    studies.find((study) => study.id === selectedStudyId)?.title || "General / No Study";
  const currentModelInfo = getAIModel(selectedModel) || AVAILABLE_MODELS[0];
  const isBusy = isGenerating || isLoadingConversation || isSavingSettings;

  // Filtered conversation list
  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    const q = searchQuery.toLowerCase();
    return conversations.filter((c) => (c.title || "").toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  return (
    <div className="fixed inset-0 flex h-[100dvh] max-h-[100dvh] w-full flex-col md:flex-row overflow-hidden bg-background font-sans text-foreground md:p-3 md:gap-3 selection:bg-emerald-500/20">
      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <button
          aria-label="Close chat history"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden animate-in fade-in duration-200"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Floating Sidebar — matches ResearcherLayoutShell / Sidebar.tsx */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border bg-card shadow-sm transition-all duration-200 md:static md:h-full md:translate-x-0 md:rounded-2xl md:border md:bg-card/70 md:shadow-xs ${
          isSidebarOpen ? "translate-x-0 w-64" : "-translate-x-full md:translate-x-0"
        } ${
          isDesktopSidebarCollapsed
            ? "md:hidden"
            : "md:w-60 md:shrink-0"
        }`}
      >
        {/* Sidebar Header (h-16 matching Sidebar.tsx) */}
        <div className="mx-3 flex h-16 shrink-0 items-center justify-between border-b border-border/60 px-1">
          <Link
            href="/researcher"
            className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
          >
            <TinatLogo size={22} variant="color" />
            <div>
              <p className="text-sm font-bold leading-tight text-foreground">Tinat AI</p>
              <span className="mt-0.5 inline-flex rounded bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Researcher
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* New Session Button */}
        <div className="px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={startNewChat}
            disabled={isGenerating}
            className="flex w-full items-center justify-between rounded-md border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              New chat
            </span>
            <kbd className="hidden sm:inline-block rounded border border-border/80 bg-muted/60 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
              ⌘N
            </kbd>
          </button>
        </div>

        {/* Search input when history grows */}
        {conversations.length > 5 && (
          <div className="px-3 pb-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search chats..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-md border border-border/70 bg-background/80 py-1.5 pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-emerald-500/50 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sessions List */}
        <div className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5">
          {!isLoading && filteredConversations.length > 0 && (
            <p className="px-2 pb-1 pt-1 text-[11px] font-medium text-muted-foreground">
              Recent
            </p>
          )}
          {isLoading ? (
            <div className="space-y-1.5 py-1">
              <div className="h-8 animate-pulse rounded-md bg-muted/60" />
              <div className="h-8 animate-pulse rounded-md bg-muted/60" />
              <div className="h-8 animate-pulse rounded-md bg-muted/60" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="px-2 py-6 text-center text-[11px] text-muted-foreground">
              {searchQuery ? "No matching chats." : "No chats yet."}
            </div>
          ) : (
            filteredConversations.map((conversation) => {
              const isActive = conversation.id === activeConversationId;
              const isConfirmingDelete = deletingConversationId === conversation.id;

              if (isConfirmingDelete) {
                return (
                  <div
                    key={conversation.id}
                    className="my-1 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs space-y-1.5"
                  >
                    <p className="truncate font-medium text-foreground">Delete this chat?</p>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingConversationId(null);
                        }}
                        className="rounded-sm px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={(e) => void handleDeleteConversation(conversation.id, e)}
                        className="rounded-sm bg-destructive px-2 py-0.5 text-[11px] font-semibold text-destructive-foreground hover:bg-destructive/90 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={conversation.id}
                  className={`group flex items-center gap-1 rounded-md pr-1 transition-colors ${
                    isActive
                      ? "bg-emerald-500/10 font-medium text-emerald-800 dark:text-emerald-200"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void openConversation(conversation.id)}
                    disabled={isBusy}
                    className="flex min-w-0 flex-1 items-center gap-2 py-2 pl-2 pr-1 text-left"
                  >
                    <MessageSquare
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground/70"
                      }`}
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px]">
                      {displayTitle(conversation.title)}
                    </span>
                  </button>

                  <button
                    type="button"
                    aria-label="Delete chat"
                    title="Delete session"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeletingConversationId(conversation.id);
                    }}
                    className="shrink-0 rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Sidebar Footer — aligned with Sidebar.tsx */}
        <div className="mx-3 mt-auto space-y-1 border-t border-border/60 py-2.5">
          <Link
            href="/researcher"
            className="flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Dashboard</span>
          </Link>
          <button
            type="button"
            onClick={() => setIsDesktopSidebarCollapsed(true)}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
            className="hidden md:flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <PanelLeftClose className="h-4 w-4 shrink-0" />
            <span>Collapse</span>
          </button>
        </div>
      </aside>

      {/* Main Floating Content Frame — matches ResearcherLayoutShell */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-muted/10 md:rounded-2xl md:border md:border-border/70 md:bg-card/20">
        {/* Minimal Single-Row Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-border/60 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground md:hidden"
              aria-label="Open sidebar"
            >
              <Menu className="h-4 w-4" />
            </button>

            {isDesktopSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsDesktopSidebarCollapsed(false)}
                className="hidden md:flex rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <h1 className="max-w-[200px] truncate text-sm font-semibold text-foreground sm:max-w-md">
              {activeConversationId
                ? displayTitle(conversations.find((item) => item.id === activeConversationId)?.title || null)
                : "New chat"}
            </h1>
            {isSavingSettings && (
              <span className="text-[11px] text-muted-foreground">Saving...</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={startNewChat}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted md:hidden"
              title="New chat"
              aria-label="New chat"
            >
              <Plus className="h-4 w-4" />
            </button>

            {/* Desktop Study Context Selector */}
            <div className="relative hidden md:block">
              <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border/80 bg-background/90 px-2.5 text-xs text-foreground transition-colors hover:bg-muted">
                <Database className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <select
                  aria-label="Study context"
                  value={selectedStudyId}
                  disabled={isBusy}
                  onChange={(e) => void saveChatSettings(e.target.value, selectedModel)}
                  className="max-w-[180px] cursor-pointer appearance-none truncate bg-transparent pr-4 text-xs font-medium text-foreground outline-none"
                >
                  <option value="">No study attached</option>
                  {studies.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-muted-foreground" />
              </label>
            </div>

            {/* Desktop Model Selector */}
            <div className="relative hidden md:block">
              <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border/80 bg-background/90 px-2.5 text-xs text-foreground transition-colors hover:bg-muted">
                <Layers className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <select
                  aria-label="AI model"
                  value={selectedModel}
                  disabled={isBusy}
                  onChange={(e) => {
                    const m = getAIModel(e.target.value);
                    if (m) void saveChatSettings(selectedStudyId, m.id);
                  }}
                  className="max-w-[150px] cursor-pointer appearance-none truncate bg-transparent pr-4 text-xs font-medium text-foreground outline-none"
                >
                  {AVAILABLE_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2 h-3 w-3 text-muted-foreground" />
              </label>
            </div>

            {/* Mobile Settings Trigger */}
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:hidden"
              title="Context & model settings"
              aria-label="Context and model settings"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            {activeConversationId && (
              <button
                type="button"
                onClick={() => setShowDeleteActiveConfirm((prev) => !prev)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                title="Delete chat"
                aria-label="Delete chat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Delete Confirmation Strip */}
        {showDeleteActiveConfirm && activeConversationId && (
          <div className="flex items-center justify-between gap-3 border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-xs text-foreground">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
              <span>Delete this conversation permanently?</span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDeleteActiveConfirm(false)}
                className="rounded-sm px-2 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteConversation(activeConversationId)}
                className="rounded-sm bg-destructive px-2.5 py-0.5 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        )}

        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 md:px-8 overscroll-contain [scrollbar-gutter:stable]">
          <div className="mx-auto max-w-3xl space-y-6 pb-8">
            {isLoadingConversation ? (
              <div className="flex flex-col items-center justify-center space-y-2 py-24 text-xs text-muted-foreground">
                <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>Loading chat...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="flex min-h-[54vh] flex-col items-center justify-center px-2 py-8 text-center">
                <TinatLogo size={36} variant="color" className="mb-4" />
                <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  What are you researching?
                </h2>
                <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Explore study results, draft survey questions, or check methodology with your active study context.
                </p>

                <div className="mt-7 grid w-full max-w-xl gap-2 text-left sm:grid-cols-2">
                  {[
                    {
                      label: "Summarize study findings",
                      prompt: "Summarize the key descriptive findings and response trends from my active study.",
                    },
                    {
                      label: "Draft survey questions",
                      prompt: "Draft 5 Likert-scale questions on treatment adherence and barrier perception.",
                    },
                    {
                      label: "Analyze demographics",
                      prompt: "Break down sample demographics and evaluate geographic distribution across regions.",
                    },
                    {
                      label: "Ethics & consent check",
                      prompt: "Highlight participant consent and data confidentiality safeguards for this protocol.",
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => {
                        setInput(item.prompt);
                        inputRef.current?.focus();
                      }}
                      className="rounded-md border border-border/80 bg-card/80 p-3 text-left transition-colors hover:border-border hover:bg-muted/60"
                    >
                      <p className="text-xs font-medium text-foreground">{item.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => {
                const isUser = message.role === "user";

                if (isUser) {
                  return (
                    <div key={message.id || index} className="group flex justify-end">
                      <div className="max-w-[88%] sm:max-w-[78%]">
                        <div className="rounded-xl rounded-tr-sm border border-border bg-muted/80 px-4 py-2.5 text-sm leading-relaxed text-foreground">
                          <p className="whitespace-pre-wrap">{message.content}</p>
                        </div>
                        <div className="mt-1 flex items-center justify-end gap-2 pr-1 text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(message.content, index)}
                            className="inline-flex items-center gap-1 hover:text-foreground"
                            title="Copy message"
                          >
                            {copiedIndex === index ? (
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(message.id, index)}
                            className="inline-flex items-center gap-1 hover:text-destructive"
                            title="Delete message"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                const isStreamingMessage = message.id === "streaming-assistant";
                return (
                  <div key={message.id || index} className="group flex gap-3">
                    <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center">
                      <TinatLogo size={20} variant="color" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="text-sm leading-relaxed text-foreground">
                        <ArtifactRenderer content={message.content} />
                      </div>

                      {!isStreamingMessage && (
                        <div className="flex items-center gap-3 pt-1 text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(message.content, index)}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                          >
                            {copiedIndex === index ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteMessage(message.id, index)}
                            className="inline-flex items-center gap-1 hover:text-destructive transition-colors"
                            title="Delete response"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isGenerating && !messages.some((m) => m.id === "streaming-assistant") && (
              <div className="mx-auto w-full max-w-md animate-in fade-in">
                <AIRequestProgress
                  title="Working through your question"
                  steps={[
                    "Reviewing your question and recent conversation",
                    selectedStudyId
                      ? `Using context from ${selectedStudyTitle}`
                      : "Preparing a general research response",
                    `Generating an answer with ${currentModelInfo.name}`,
                  ]}
                />
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Seamless Floating Composer Dock */}
        <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="mx-auto max-w-3xl">
            {error && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-destructive/20 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
                <div className="flex min-w-0 items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{error}</span>
                </div>
                <button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="shrink-0 p-0.5">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="rounded-xl border border-border bg-card shadow-xs transition-colors focus-within:border-emerald-500/50 focus-within:ring-2 focus-within:ring-emerald-500/10">
              <textarea
                ref={inputRef}
                rows={1}
                aria-label="Ask Tinat AI"
                placeholder={
                  selectedStudyId
                    ? `Ask about ${selectedStudyTitle}...`
                    : "Ask anything about your research..."
                }
                value={input}
                disabled={isBusy}
                onChange={(e) => {
                  setInput(e.target.value);
                  e.target.style.height = "auto";
                  e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                className="max-h-44 min-h-[48px] w-full resize-none bg-transparent px-4 pt-3 pb-1.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground outline-none"
              />

              <div className="flex items-center justify-between px-3 pb-2.5 pt-1">
                <div className="flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex min-w-0 items-center gap-1.5 md:hidden" title={selectedStudyTitle}>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span className="max-w-[180px] truncate">{selectedStudyTitle}</span>
                  </span>
                  <span className="hidden md:inline">Shift+Enter for new line</span>
                </div>

                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!input.trim() || isBusy}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background transition-all hover:opacity-90 active:scale-95 disabled:pointer-events-none disabled:opacity-30"
                  aria-label="Send prompt"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowUp className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <p className="mt-1.5 text-center text-[11px] text-muted-foreground">
              Verify statistical results and clinical decisions against primary study data.
            </p>
          </div>
        </div>
      </main>

      {/* Mobile Context & Model Settings Modal */}
      {showSettingsModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-xs sm:items-center"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm space-y-4 rounded-xl border border-border bg-card p-5 shadow-xl animate-in slide-in-from-bottom-4"
          >
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-semibold text-foreground">Chat settings</h3>
              </div>
              <button
                type="button"
                aria-label="Close settings"
                onClick={() => setShowSettingsModal(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Database className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Study context
              </label>
              <select
                value={selectedStudyId}
                onChange={(e) => void saveChatSettings(e.target.value, selectedModel)}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-emerald-500"
              >
                <option value="">No study attached</option>
                {studies.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                <Layers className="h-3.5 w-3.5 text-muted-foreground" />
                AI model
              </label>
              <select
                value={selectedModel}
                onChange={(e) => {
                  const m = getAIModel(e.target.value);
                  if (m) void saveChatSettings(selectedStudyId, m.id);
                }}
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-emerald-500"
              >
                {AVAILABLE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.badge}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowSettingsModal(false)}
              className="w-full rounded-md bg-foreground py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
