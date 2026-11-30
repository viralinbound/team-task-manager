"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Notification } from "@/lib/types";
import { cn, timeAgo } from "@/lib/format";
import { Button, Empty, Icon, PageHeader } from "@/components/ui";
import { tr } from "@/lib/i18n";

const KIND: Record<Notification["kind"], { icon: string; tone: string; label: string }> = {
  assigned: { icon: "me", tone: "bg-brand-soft text-brand", label: "Assigned" },
  mention: { icon: "chat", tone: "bg-medium-soft text-medium", label: "Mention" },
  comment: { icon: "chat", tone: "bg-sunken text-ink-soft", label: "Comment" },
  due: { icon: "clock", tone: "bg-high-soft text-high", label: "Due" },
  overdue: { icon: "clock", tone: "bg-urgent-soft text-urgent", label: "Overdue" },
  approval: { icon: "check", tone: "bg-ok-soft text-ok", label: "Approval" },
  request: { icon: "inbox", tone: "bg-high-soft text-high", label: "Request" },
  team: { icon: "team", tone: "bg-sunken text-ink-soft", label: "Team" },
};

export default function NotificationsPage() {
  const s = useStore();
  const router = useRouter();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const mine = s.notifications.filter((n) => n.userId === s.me.id && (!unreadOnly || !n.read));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={tr("Notifications")} sub={tr("Assignments, mentions, approvals and deadlines.")}>
        <Button variant="outline" size="sm" onClick={() => setUnreadOnly((v) => !v)}>
          {unreadOnly ? tr("Show all") : tr("Unread only")}
        </Button>
        <Button variant="ghost" size="sm" onClick={s.markAllRead}>
          {tr("Mark all read")}
        </Button>
        {s.notifications.some((n) => n.userId === s.me.id && n.read) && (
          <Button variant="ghost" size="sm" onClick={() => confirm(tr("Delete all read notifications?")) && s.clearReadNotifications()}>
            <Icon name="trash" size={14} /> {tr("Clear read")}
          </Button>
        )}
      </PageHeader>
      {mine.length === 0 ? (
        <Empty title={tr("You're all caught up")} />
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
          {mine.map((n, i) => {
            const k = KIND[n.kind];
            return (
              <li key={n.id} className={cn("group relative", i > 0 && "border-t border-line")}>
                <button
                  onClick={() => s.deleteNotification(n.id)}
                  className="absolute top-3 right-3 z-10 rounded p-1 text-faint opacity-0 group-hover:opacity-100 hover:bg-sunken hover:text-urgent focus:opacity-100"
                  aria-label={tr("Delete notification")}
                >
                  <Icon name="x" size={14} />
                </button>
                <button
                  onClick={() => {
                    s.markRead(n.id);
                    router.push(n.href);
                  }}
                  className={cn("flex w-full items-start gap-4 px-5 py-4 text-left hover:bg-canvas/60", !n.read && "bg-brand-soft/25")}
                >
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full", k.tone)}>
                    <Icon name={k.icon} size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", n.read ? "text-ink-soft" : "font-medium text-ink")}>{n.text}</span>
                    <span className="text-xs text-faint">
                      {tr(k.label)} · {timeAgo(n.at)}
                    </span>
                  </span>
                  {!n.read && <span className="mt-2 mr-6 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
