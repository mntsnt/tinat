"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TinatLogo } from "../components/ui/TinatLogo";
import { AIActivitySteps, type AIActivityStep } from "./components/AIActivitySteps";
import {
  AlertCircle,
  ArrowUp,
  BarChart3,
  BookOpen,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  Database,
  FileSearch,
  GitFork,
  Layers,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type { AIChatMessage } from "@/lib/ai/providers";
import { AVAILABLE_MODELS, getAIModel, type AIModelId } from "@/lib/ai/models";
import type { LiteratureMode } from "@/lib/ai/literatureContext";
import { ArtifactRenderer } from "./components/ArtifactRenderer";
import {
  AI_ACTIVE_CONVERSATION_EVENT,
  AI_CONVERSATIONS_CHANGED_EVENT,
  AI_NEW_CHAT_EVENT,
} from "../components/layout/SidebarChatHistory";

type ChatMessageItem = {
  id?: string;
  role: AIChatMessage["role"];
  content: string;
  steps?: AIActivityStep[];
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

type ContextOption = {
  id: string;
  title: string;
  kind: "study" | "form";
};

const DEFAULT_MODEL = AVAILABLE_MODELS[0].id;

const PROMPT_SUGGESTIONS = [
  {
    category: "Statistics",
    icon: BarChart3,
    prompt: "Is there a significant difference between groups in my dataset?",
  },
  {
    category: "Quality audit",
    icon: ShieldCheck,
    prompt: "Audit my study for missing data, skew, and wording bias",
  },
  {
    category: "Literature",
    icon: FileSearch,
    prompt: "Search recent PubMed studies on hypertension adherence in Ethiopia",
  },
  {
    category: "Diagrams",
    icon: GitFork,
    prompt: "Draw a CONSORT participant flow diagram for 500 screened",
  },
  {
    category: "Form builder",
    icon: ClipboardList,
    prompt: "Draft an 8-question feedback form with skip logic",
  },
  {
    category: "Charts",
    icon: BarChart3,
    prompt: "Show a D3 bar chart of my top question's responses",
  },
];

function errorMessage(data: { error?: string }, fallback: string) {
  return data.error || fallback;
}

function displayTitle(title: string | null) {
  return title?.trim() || "New chat";
}

function notifyConversationsChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(AI_CONVERSATIONS_CHANGED_EVENT));
  }
}

function notifyActiveConversation(id: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(AI_ACTIVE_CONVERSATION_EVENT, { detail: { id } })
    );
  }
}

export default function AIChatPage() {
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [activeTitle, setActiveTitle] = useState<string | null>(null);
  const [studies, setStudies] = useState<ContextOption[]>([]);
  const [forms, setForms] = useState<ContextOption[]>([]);
  const [activeConversationId, setActiveConversationId] = useState("");
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState<AIModelId>(DEFAULT_MODEL);
  const [selectedStudyId, setSelectedStudyId] = useState("");
  const [literatureMode, setLiteratureMode] = useState<LiteratureMode>("auto");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [error, setError] = useState("");
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [showDeleteActiveConfirm, setShowDeleteActiveConfirm] = useState(false);
  const [isDeletingConversation, setIsDeletingConversation] = useState(false);
  const [deletingMessageId, setDeletingMessageId] = useState<string | null>(null);
  const [liveSteps, setLiveSteps] = useState<AIActivityStep[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const openConversation = useCallback(
    async (conversationId: string) => {
      if (!conversationId) return;
      setIsLoadingConversation(true);
      setError("");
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
        setActiveTitle(conversation.title);
        setMessages(
          conversation.messages
            .filter((message) => message.role === "USER" || message.role === "ASSISTANT")
            .map((message) => ({
              id: message.id,
              role: message.role.toLowerCase() as AIChatMessage["role"],
              content: message.content,
            }))
        );
        setSelectedStudyId(conversation.studyId || "");
        setSelectedModel(getAIModel(conversation.model)?.id || DEFAULT_MODEL);
        notifyActiveConversation(conversation.id);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not open this chat.");
      } finally {
        setIsLoadingConversation(false);
      }
    },
    []
  );

  const startNewChat = useCallback(() => {
    if (isGenerating) return;
    setActiveConversationId("");
    setActiveTitle(null);
    setMessages([]);
    setError("");
    setShowDeleteActiveConfirm(false);
    notifyActiveConversation("");
    if (typeof window !== "undefined" && window.location.search) {
      router.replace("/ai");
    }
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [isGenerating, router]);

  useEffect(() => {
    let mounted = true;
    async function loadSources() {
      try {
        const [studiesRes, formsRes] = await Promise.all([
          fetch("/api/studies"),
          fetch("/api/forms"),
        ]);
        const [studiesData, formsData] = await Promise.all([
          studiesRes.ok
            ? (studiesRes.json() as Promise<{ studies?: Array<{ id: string; title: string }> }>)
            : Promise.resolve<{ studies?: Array<{ id: string; title: string }> }>({}),
          formsRes.ok
            ? (formsRes.json() as Promise<{ forms?: Array<{ id: string; title: string }> }>)
            : Promise.resolve<{ forms?: Array<{ id: string; title: string }> }>({}),
        ]);
        if (!mounted) return;
        const studyList: ContextOption[] = (studiesData.studies || []).map((s) => ({
          id: s.id,
          title: s.title,
          kind: "study",
        }));
        const formList: ContextOption[] = (formsData.forms || []).map((f) => ({
          id: f.id,
          title: f.title,
          kind: "form",
        }));
        setStudies(studyList);
        setForms(formList);
        if (studyList.length > 0) {
          setSelectedStudyId((prev) => prev || studyList[0].id);
        } else if (formList.length > 0) {
          setSelectedStudyId((prev) => prev || formList[0].id);
        }
      } catch {
        // Keep page usable even without source lists
      }
    }
    void loadSources();

    if (typeof window !== "undefined") {
      const initialId = new URLSearchParams(window.location.search).get("c");
      if (initialId) {
        void openConversation(initialId);
      }
    }
    return () => {
      mounted = false;
    };
  }, [openConversation]);

  // Listen for sidebar selection & new-chat events
  useEffect(() => {
    const onSelect = (event: Event) => {
      const id = (event as CustomEvent<{ id?: string }>).detail?.id || "";
      if (id && id !== activeConversationId && !isGenerating) {
        void openConversation(id);
      }
    };
    const onNew = () => {
      if (!isGenerating) {
        setActiveConversationId("");
        setActiveTitle(null);
        setMessages([]);
        setError("");
        setShowDeleteActiveConfirm(false);
        window.setTimeout(() => inputRef.current?.focus(), 0);
      }
    };
    const onShortcut = (event: KeyboardEvent) => {
      const target = event.target;
      const isEditing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n" && !isEditing) {
        event.preventDefault();
        startNewChat();
      }
    };

    window.addEventListener(AI_ACTIVE_CONVERSATION_EVENT, onSelect);
    window.addEventListener(AI_NEW_CHAT_EVENT, onNew);
    window.addEventListener("keydown", onShortcut);
    return () => {
      window.removeEventListener(AI_ACTIVE_CONVERSATION_EVENT, onSelect);
      window.removeEventListener(AI_NEW_CHAT_EVENT, onNew);
      window.removeEventListener("keydown", onShortcut);
    };
  }, [activeConversationId, isGenerating, openConversation, startNewChat]);

  useEffect(() => {
    if (messages.length === 0) return;
    messagesEndRef.current?.scrollIntoView({
      behavior: isGenerating ? "auto" : "smooth",
      block: "end",
    });
  }, [messages, isGenerating]);

  const saveChatSettings = async (studyId: string, model: AIModelId) => {
    if (activeConversationId) {
      setIsSavingSettings(true);
      setError("");
      try {
        const response = await fetch(`/api/ai/conversations/${activeConversationId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studyId: studyId || null, model }),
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

  const handleSend = async (rawMessage = input) => {
    const content = rawMessage.trim();
    if (!content || isGenerating || isLoadingConversation || isSavingSettings) return;

    setError("");
    setInput("");
    setLiveSteps([]);
    if (inputRef.current) inputRef.current.style.height = "auto";
    setMessages((previous) => [...previous, { role: "user", content }]);
    setIsGenerating(true);

    try {
      let conversationId = activeConversationId;
      if (!conversationId) {
        const title = content.length > 56 ? `${content.slice(0, 53).trimEnd()}…` : content;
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
        setActiveTitle(createData.conversation.title);
        router.replace(`/ai?c=${encodeURIComponent(conversationId)}`);
        notifyActiveConversation(conversationId);
        notifyConversationsChanged();
      }

      const response = await fetch(`/api/ai/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream, application/json",
        },
        body: JSON.stringify({ content, literatureMode }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (response.ok && contentType.includes("text/event-stream") && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let streamedContent = "";
        const collectedSteps: AIActivityStep[] = [];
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
            if (line.startsWith("event:")) eventName = line.slice(6).trim();
            else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length === 0) return;

          let parsed: {
            text?: string;
            error?: string;
            userMessage?: StoredMessage;
            message?: StoredMessage;
            id?: string;
            kind?: AIActivityStep["kind"];
            label?: string;
            detail?: string;
            status?: AIActivityStep["status"];
            links?: AIActivityStep["links"];
          } | null = null;
          try {
            parsed = JSON.parse(dataLines.join("\n"));
          } catch {
            return;
          }

          if (eventName === "step" && parsed?.id && parsed?.label && parsed?.status && parsed?.kind) {
            const incomingStep: AIActivityStep = {
              id: parsed.id,
              kind: parsed.kind,
              label: parsed.label,
              detail: parsed.detail,
              status: parsed.status,
              ...(Array.isArray(parsed.links) ? { links: parsed.links } : {}),
            };
            const existingIdx = collectedSteps.findIndex((s) => s.id === incomingStep.id);
            if (existingIdx >= 0) collectedSteps[existingIdx] = incomingStep;
            else collectedSteps.push(incomingStep);
            setLiveSteps([...collectedSteps]);
          } else if (eventName === "meta" && parsed?.userMessage) {
            setMessages((previous) => {
              const updated = [...previous];
              const idx = updated.findLastIndex((m) => m.role === "user" && !m.id);
              if (idx >= 0) updated[idx] = { ...updated[idx], id: parsed!.userMessage!.id };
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
                  steps: [...collectedSteps],
                };
              } else {
                updated.push({
                  id: "streaming-assistant",
                  role: "assistant",
                  content: currentText,
                  steps: [...collectedSteps],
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
        if (buffer.trim()) processEventBlock(buffer);

        if (streamErrorMsg) {
          setMessages((previous) => previous.filter((m) => m.id !== "streaming-assistant"));
          throw new Error(streamErrorMsg);
        }

        const donePayload = finalDone as {
          message?: StoredMessage;
          userMessage?: StoredMessage;
        } | null;

        if (!donePayload?.message) {
          setMessages((previous) => previous.filter((m) => m.id !== "streaming-assistant"));
          throw new Error("Tinat AI could not respond. Please try again.");
        }

        setMessages((previous) => {
          const updated = previous.filter((m) => m.id !== "streaming-assistant");
          if (donePayload.userMessage) {
            const idx = updated.findLastIndex((m) => m.role === "user" && !m.id);
            if (idx >= 0) updated[idx] = { ...updated[idx], id: donePayload.userMessage.id };
          }
          return [
            ...updated,
            {
              id: donePayload.message!.id,
              role: "assistant",
              content: donePayload.message!.content,
              steps: collectedSteps.map((s) => ({ ...s, status: "done" })),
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

      notifyConversationsChanged();
    } catch (sendError) {
      setMessages((previous) => previous.filter((m) => m.id !== "streaming-assistant"));
      setError(sendError instanceof Error ? sendError.message : "Tinat AI could not respond.");
    } finally {
      setIsGenerating(false);
      setLiveSteps([]);
    }
  };

  const handleDeleteActiveConversation = async () => {
    if (!activeConversationId || isDeletingConversation) return;
    setIsDeletingConversation(true);
    setError("");
    try {
      const response = await fetch(`/api/ai/conversations/${activeConversationId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(errorMessage(data, "Could not delete chat."));
      notifyConversationsChanged();
      startNewChat();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete chat.");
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
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(errorMessage(data, "Could not delete message."));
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

  const allSources = [...studies, ...forms];
  const selectedSource = allSources.find((item) => item.id === selectedStudyId) || null;
  const selectedStudyTitle = selectedSource?.title || "No study or form";
  const isSelectedForm = selectedSource?.kind === "form";
  const currentModelInfo = getAIModel(selectedModel) || AVAILABLE_MODELS[0];
  const isBusy = isGenerating || isLoadingConversation || isSavingSettings;
  const isEmpty = messages.length === 0 && !isLoadingConversation;

  function renderComposerCard(large = false) {
    return (
      <div className="space-y-2">
        <div className="overflow-hidden rounded-xl border border-border bg-card transition-colors focus-within:border-emerald-600/50 focus-within:ring-2 focus-within:ring-emerald-600/10">
          <div className={large ? "px-4 pt-3.5 pb-2" : "px-3.5 pt-2.5 pb-1.5"}>
            <textarea
              ref={inputRef}
              rows={large ? 2 : 1}
              aria-label="Ask Tinat AI"
              placeholder={
                selectedSource
                  ? `Ask about "${selectedStudyTitle}", request a statistical test, or search literature…`
                  : "Ask about your study or form data, request a diagram, or search literature…"
              }
              value={input}
              disabled={isBusy}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              className={`max-h-40 w-full resize-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground outline-none ${
                large ? "min-h-[60px]" : "min-h-[38px]"
              }`}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-muted/25 px-2.5 py-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {/* Attach Study or Form */}
              <label
                className={`relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors ${
                  selectedSource
                    ? "border-emerald-600/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/15 dark:text-emerald-200"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {isSelectedForm ? (
                  <ClipboardList className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Database className="h-3.5 w-3.5 shrink-0" />
                )}
                <select
                  aria-label="Study or form context"
                  value={selectedStudyId}
                  disabled={isBusy}
                  onChange={(e) => void saveChatSettings(e.target.value, selectedModel)}
                  className="max-w-[180px] cursor-pointer appearance-none truncate bg-transparent pr-4 text-xs font-medium outline-none"
                >
                  <option value="" className="bg-card text-foreground">
                    Attach data
                  </option>
                  {studies.length > 0 && (
                    <optgroup label="Studies" className="bg-card text-foreground">
                      {studies.map((s) => (
                        <option key={s.id} value={s.id} className="bg-card text-foreground">
                          {s.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {forms.length > 0 && (
                    <optgroup label="Tinat Forms" className="bg-card text-foreground">
                      {forms.map((f) => (
                        <option key={f.id} value={f.id} className="bg-card text-foreground">
                          {f.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 opacity-60" />
              </label>

              {/* Literature source mode */}
              <label
                className="relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                title="Search PubMed, ScholarXiv & ClinicalTrials.gov"
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <select
                  aria-label="Literature search mode"
                  value={literatureMode}
                  disabled={isBusy}
                  onChange={(e) => setLiteratureMode(e.target.value as LiteratureMode)}
                  className="cursor-pointer appearance-none bg-transparent pr-4 text-xs font-medium outline-none"
                >
                  <option value="auto" className="bg-card text-foreground">
                    Auto search
                  </option>
                  <option value="on" className="bg-card text-foreground">
                    Always search
                  </option>
                  <option value="off" className="bg-card text-foreground">
                    Data only
                  </option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 opacity-60" />
              </label>

              {isSavingSettings && (
                <span className="px-1 text-[11px] text-muted-foreground">Saving…</span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {/* Model selector */}
              <label className="relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                <Layers className="h-3.5 w-3.5 shrink-0" />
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
                    <option key={m.id} value={m.id} className="bg-card text-foreground">
                      {m.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-1.5 h-3 w-3 opacity-60" />
              </label>

              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={!input.trim() || isBusy}
                aria-label="Send prompt"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white transition-colors hover:bg-emerald-700 disabled:pointer-events-none disabled:opacity-35"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ArrowUp className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>
        {large && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground/80">
            <span>Shift + Enter for new line</span>
            <span>Verify statistical output before publication</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
      {/* Minimal Context Header (only shown once a conversation is active) */}
      {!isEmpty && (
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-border/60 px-4 sm:px-6">
          <h1 className="truncate text-sm font-semibold text-foreground">
            {displayTitle(activeTitle)}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={startNewChat}
              disabled={isGenerating}
              className="inline-flex h-7 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New chat</span>
            </button>
            {activeConversationId && (
              <button
                type="button"
                onClick={() => setShowDeleteActiveConfirm((prev) => !prev)}
                aria-label="Delete chat"
                title="Delete chat"
                className="flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </header>
      )}

      {showDeleteActiveConfirm && activeConversationId && (
        <div className="flex items-center justify-between gap-3 border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-xs text-foreground sm:px-6">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-destructive" />
            Delete this conversation permanently?
          </span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowDeleteActiveConfirm(false)}
              className="rounded-sm px-2 py-0.5 font-medium text-muted-foreground hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeletingConversation}
              onClick={() => void handleDeleteActiveConversation()}
              className="rounded-sm bg-destructive px-2.5 py-0.5 font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Main Stage */}
      {isEmpty ? (
        <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-10 sm:px-6">
          <div className="w-full max-w-3xl space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                <TinatLogo size={16} variant="color" />
                <span>Tinat AI</span>
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                Analyze a study, form, or literature.
              </h1>
              <p className="max-w-xl text-xs text-muted-foreground sm:text-sm">
                Exact statistical tests, data quality audits, flowcharts, and live PubMed · ScholarXiv · ClinicalTrials.gov search.
              </p>
            </div>

            {error && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span className="truncate">{error}</span>
                <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {renderComposerCard(true)}

            <div className="pt-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PROMPT_SUGGESTIONS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.prompt}
                      type="button"
                      onClick={() => {
                        setInput(item.prompt);
                        inputRef.current?.focus();
                      }}
                      className="group flex flex-col items-start gap-1.5 rounded-lg border border-border/70 bg-card/60 p-3.5 text-left transition-colors hover:border-foreground/20 hover:bg-card"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" />
                        <span>{item.category}</span>
                      </span>
                      <span className="text-[13px] font-medium leading-snug text-foreground">
                        {item.prompt}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 md:px-8 overscroll-contain [scrollbar-gutter:stable]">
            <div className="mx-auto max-w-3xl space-y-6 pb-6">
              {isLoadingConversation ? (
                <div className="flex flex-col items-center justify-center space-y-2 py-24 text-xs text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
                  <span>Loading chat…</span>
                </div>
              ) : (
                messages.map((message, index) => {
                  const isUser = message.role === "user";

                  if (isUser) {
                    return (
                      <div key={message.id || index} className="group flex justify-end">
                        <div className="max-w-[88%] sm:max-w-[78%]">
                          <div className="rounded-2xl rounded-br-sm border border-border bg-muted/80 px-4 py-2.5 text-sm leading-relaxed text-foreground">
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
                        {((isStreamingMessage && liveSteps.length > 0) ||
                          (message.steps && message.steps.length > 0)) && (
                          <AIActivitySteps
                            steps={isStreamingMessage ? liveSteps : message.steps!}
                            isRunning={isStreamingMessage}
                          />
                        )}
                        <div className="text-sm leading-relaxed text-foreground">
                          <ArtifactRenderer content={message.content} />
                        </div>
                        {!isStreamingMessage && (
                          <div className="flex items-center gap-3 pt-1 text-[11px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => handleCopyMessage(message.content, index)}
                              className="inline-flex items-center gap-1 hover:text-foreground"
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
                              className="inline-flex items-center gap-1 hover:text-destructive"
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
                <div className="flex gap-3">
                  <div className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center">
                    <TinatLogo size={20} variant="color" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <AIActivitySteps
                      isRunning
                      steps={
                        liveSteps.length > 0
                          ? liveSteps
                          : [
                              {
                                id: "init",
                                kind: "generate",
                                label: `Thinking with ${currentModelInfo.name}`,
                                status: "running",
                              },
                            ]
                      }
                    />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <div className="shrink-0 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <div className="mx-auto max-w-3xl space-y-2">
              {error && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/20 bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
                  <span className="truncate">{error}</span>
                  <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {renderComposerCard(false)}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
