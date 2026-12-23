"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check } from "lucide-react";
import { PageShell } from "@/app/components/ui/PageShell";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { EmptyState } from "@/app/components/ui/EmptyState";
import { Button } from "@/app/components/ui/Button";

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  isRead: boolean;
  linkUrl: string | null;
  createdAt: string;
};

export function NotificationsCenter() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/notifications");
      if (!response.ok) throw new Error("Failed to load notifications");
      const data = await response.json();
      setNotifications(data.notifications || []);
    } catch {
      setNotifications([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => void load(), [load]);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    });
    setNotifications((items) => items.map((item) => ({ ...item, isRead: true })));
  }

  async function openNotification(item: NotificationItem) {
    if (!item.isRead) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      setNotifications((items) =>
        items.map((current) => current.id === item.id ? { ...current, isRead: true } : current),
      );
    }
    if (item.linkUrl) router.push(item.linkUrl);
  }

  const unreadCount = notifications.filter((item) => !item.isRead).length;

  return (
    <PageShell>
      <PageHeader
        eyebrow="Workspace"
        title="Notifications"
        description="Updates, assignments, approvals, and platform events."
        actions={
          unreadCount > 0 ? (
            <Button variant="outline" size="sm" onClick={() => void markAllRead()} className="gap-1.5">
              <Check className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          ) : undefined
        }
      />
      {loading ? (
        <div className="rounded-md border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Assignments, approvals, and platform events will appear here."
        />
      ) : (
        <div className="overflow-hidden rounded-md border border-border bg-card divide-y divide-border">
          {notifications.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => void openNotification(item)}
              className={`flex w-full gap-3 px-4 py-4 text-left transition-colors hover:bg-muted ${item.isRead ? "" : "bg-emerald-500/5"}`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Bell className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground">{item.title}</span>
                <span className="mt-1 block text-sm leading-6 text-muted-foreground">{item.message}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {new Date(item.createdAt).toLocaleString()}
                </span>
              </span>
              {!item.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />}
            </button>
          ))}
        </div>
      )}
    </PageShell>
  );
}
