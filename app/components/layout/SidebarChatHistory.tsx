"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2, X } from "lucide-react";
import { cn } from "../../../lib/utils";

type ConversationSummary = {
  id: string;
  title: string | null;
  updatedAt: string;
};

interface SidebarChatHistoryProps {
  onNavigate?: () => void;
}

export const AI_CONVERSATIONS_CHANGED_EVENT = "tinat:ai-conversations-changed";
export const AI_ACTIVE_CONVERSATION_EVENT = "tinat:ai-active-conversation";
export const AI_NEW_CHAT_EVENT = "tinat:ai-new-chat";

function displayTitle(title: string | null) {
  return title?.trim() || "New chat";
}

function groupConversations(items: ConversationSummary[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

  const today: ConversationSummary[] = [];
  const last7Days: ConversationSummary[] = [];
  const older: ConversationSummary[] = [];

  for (const item of items) {
    const time = new Date(item.updatedAt).getTime();
    if (Number.isFinite(time) && time >= startOfToday) {
      today.push(item);
    } else if (Number.isFinite(time) && time >= sevenDaysAgo) {
      last7Days.push(item);
    } else {
      older.push(item);
    }
  }

  return [
    { label: "Today", items: today },
    { label: "Previous 7 days", items: last7Days },
    { label: "Older", items: older },
  ].filter((group) => group.items.length > 0);
}

export function SidebarChatHistory({ onNavigate }: SidebarChatHistoryProps) {
  const router = useRouter();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState("");
  const [loading, setLoading] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/conversations");
      if (!res.ok) return;
      const data = (await res.json()) as { conversations?: ConversationSummary[] };
      setConversations(Array.isArray(data.conversations) ? data.conversations : []);
    } catch {
      // Quietly ignore transient sidebar fetch errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      setActiveId(params.get("c") || "");
    }
    void fetchConversations();

    const onChanged = () => {
      void fetchConversations();
    };
    const onActive = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string }>).detail;
      setActiveId(detail?.id || "");
    };

    window.addEventListener(AI_CONVERSATIONS_CHANGED_EVENT, onChanged);
    window.addEventListener(AI_ACTIVE_CONVERSATION_EVENT, onActive);
    return () => {
      window.removeEventListener(AI_CONVERSATIONS_CHANGED_EVENT, onChanged);
      window.removeEventListener(AI_ACTIVE_CONVERSATION_EVENT, onActive);
    };
  }, [fetchConversations]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((item) => (item.title || "").toLowerCase().includes(q));
  }, [conversations, searchQuery]);

  const groups = useMemo(() => groupConversations(filtered), [filtered]);

  function handleNewChat() {
    setActiveId("");
    setConfirmDeleteId(null);
    window.dispatchEvent(new CustomEvent(AI_NEW_CHAT_EVENT));
    router.push("/ai");
    onNavigate?.();
  }

  function handleSelect(id: string) {
    setActiveId(id);
    setConfirmDeleteId(null);
    router.push(`/ai?c=${encodeURIComponent(id)}`);
    window.dispatchEvent(new CustomEvent(AI_ACTIVE_CONVERSATION_EVENT, { detail: { id } }));
    onNavigate?.();
  }

  async function handleDelete(id: string) {
    if (deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/ai/conversations/${id}`, { method: "DELETE" });
      if (!res.ok) return;
      setConversations((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      if (activeId === id) {
        setActiveId("");
        window.dispatchEvent(new CustomEvent(AI_NEW_CHAT_EVENT));
        router.push("/ai");
      }
      window.dispatchEvent(new CustomEvent(AI_CONVERSATIONS_CHANGED_EVENT));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="pt-2">
      <div className="mx-1.5 mb-2.5 border-t border-border/70" />

      {/* Section header matching ScholarXiv style */}
      <div className="mb-1.5 flex items-center justify-between px-2.5">
        <span className="text-[11px] font-semibold text-muted-foreground">Chats</span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => {
                if (prev) setSearchQuery("");
                return !prev;
              });
            }}
            aria-label="Search chats"
            title="Search chats"
            className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            aria-label="New chat"
            title="New chat"
            className="rounded-sm p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="mb-2 px-1.5">
          <div className="relative flex items-center">
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter chats..."
              className="w-full rounded-md border border-border/80 bg-background py-1 pl-2.5 pr-6 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-emerald-500/50"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-1 px-2">
          <div className="h-6 animate-pulse rounded-md bg-muted/60" />
          <div className="h-6 animate-pulse rounded-md bg-muted/60" />
        </div>
      ) : groups.length === 0 ? (
        <p className="px-2.5 py-2 text-[11px] text-muted-foreground">
          {searchQuery ? "No matching chats." : "No chats yet."}
        </p>
      ) : (
        <div className="space-y-3 pb-2">
          {groups.map((group) => (
            <div key={group.label} className="space-y-0.5">
              <p className="px-2.5 pb-0.5 text-[11px] text-muted-foreground/80">
                {group.label}
              </p>
              {group.items.map((chat) => {
                const isActive = chat.id === activeId;
                if (confirmDeleteId === chat.id) {
                  return (
                    <div
                      key={chat.id}
                      className="mx-1 rounded-md border border-destructive/30 bg-destructive/5 p-1.5 text-[11px]"
                    >
                      <p className="truncate font-medium text-foreground">Delete chat?</p>
                      <div className="mt-1 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-sm px-1.5 py-0.5 text-muted-foreground hover:bg-muted"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => void handleDelete(chat.id)}
                          className="rounded-sm bg-destructive px-1.5 py-0.5 font-semibold text-destructive-foreground hover:bg-destructive/90 disabled:opacity-60"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={chat.id}
                    className={cn(
                      "group flex items-center rounded-md pr-1 transition-colors",
                      isActive
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelect(chat.id)}
                      className="min-w-0 flex-1 truncate px-2.5 py-1.5 text-left text-[12px]"
                      title={displayTitle(chat.title)}
                    >
                      {displayTitle(chat.title)}
                    </button>
                    <button
                      type="button"
                      aria-label="Delete chat"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteId(chat.id);
                      }}
                      className="shrink-0 rounded-sm p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
