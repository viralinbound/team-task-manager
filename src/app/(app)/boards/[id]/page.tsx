"use client";

import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import type { Card } from "@/lib/types";
import { cn, dueState } from "@/lib/format";
import { Kanban } from "@/components/Kanban";
import { CardModal } from "@/components/CardModal";
import { TableView } from "@/components/TableView";
import { CalendarView } from "@/components/CalendarView";
import { ProjectTools } from "@/components/ProjectTools";
import { QuickAdd } from "@/components/QuickAdd";
import { TimelineView } from "@/components/TimelineView";
import { ProjectChat, ProjectDocs } from "@/components/ProjectSpace";
import { Avatar, AvatarStack, Empty, Icon } from "@/components/ui";
import { loc, tr } from "@/lib/i18n";

export default function BoardPage() {
  return (
    <Suspense>
      <BoardInner />
    </Suspense>
  );
}

function BoardInner() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const { boardById, clientById, userById, visibleBoards, isDone } = useHelpers();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const openId = params.get("card");
  const view = (params.get("view") as "board" | "table" | "calendar" | "timeline" | "chat" | "docs" | null) ?? "board";
  const [who, setWho] = useState<string>("");
  const [label, setLabel] = useState<string>("");
  const [due, setDue] = useState<"" | "overdue" | "week">("");
  const [showArchive, setShowArchive] = useState(false);
  const [quickAdd, setQuickAdd] = useState(false);

  const board = boardById(id);
  if (!board || !visibleBoards.some((b) => b.id === id)) {
    return <Empty title={tr("Project not found")} sub={tr("It may have been removed, or you don't have access.")}><Link href="/" className="text-sm font-semibold text-brand">{tr("Back home")}</Link></Empty>;
  }
  const client = clientById(board.clientId);
  const url = (v: string, cid: string | null) => {
    const q = new URLSearchParams();
    if (v !== "board") q.set("view", v);
    if (cid) q.set("card", cid);
    const qs = q.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const open = (cid: string | null) => router.replace(url(view, cid), { scroll: false });
  const setView = (v: string) => router.replace(url(v, null), { scroll: false });
  const filtering = !!(who || label || due);
  const dim = (c: Card) => {
    if (who === "me" && !c.assigneeIds.includes(s.me.id)) return true;
    if (who && who !== "me" && !c.assigneeIds.includes(who)) return true;
    if (label && !c.labels.includes(label)) return true;
    if (due === "overdue" && dueState(c.due, isDone(c)) !== "overdue") return true;
    if (due === "week" && !(c.due && ["overdue", "today", "soon"].includes(dueState(c.due, isDone(c))))) return true;
    return false;
  };
  const archived = s.cards.filter((c) => c.boardId === id && c.archived);
  const visibleCards = s.cards.filter((c) => c.boardId === id && !c.archived && !dim(c));
  const requests = s.requests.filter((r) => r.boardId === id && r.status === "new");

  return (
    <div className="-mt-2">
      {/* board header */}
      <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3">
        {board.cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={board.cover} alt="" className="h-12 w-16 rounded-lg object-cover" />
        ) : (
          <span className="h-9 w-1.5 rounded-full" style={{ background: board.color }} />
        )}
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
            {client?.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={client.image} alt="" className="h-4 w-4 rounded object-cover" />
            )}
            {client ? client.name : tr("Internal project")}
          </p>
          <h1 className="font-display text-2xl leading-tight font-semibold">{board.name}</h1>
          {(board.description || board.dueDate) && (
            <p className="mt-0.5 max-w-xl truncate text-xs text-muted">
              {board.dueDate && <span className="font-semibold text-ink-soft">{tr("Deadline {date}", { date: new Date(board.dueDate).toLocaleDateString(loc(), { day: "numeric", month: "short" }) })}</span>}
              {board.dueDate && board.description && " · "}
              {board.description}
            </p>
          )}
        </div>
        <button onClick={() => s.toggleStar(board.id)} className={cn("rounded-md p-1.5", board.starred ? "text-high" : "text-faint hover:text-high")} aria-label={tr("Star project")}>
          <Icon name="star" size={18} fill={board.starred} />
        </button>
        <div className="ml-auto flex items-center gap-3">
          <AvatarStack users={board.memberIds.map(userById)} size={28} max={5} />
          {client && (
            <span className="hidden items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-strong sm:inline-flex">
              <Icon name="eye" size={14} /> {tr("Shared with client")}
            </span>
          )}
        </div>
      </div>

      {/* filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="scroll-thin mr-1 flex max-w-full overflow-x-auto rounded-lg border border-line bg-surface p-0.5" role="tablist" aria-label={tr("View")}>
          {(
            [
              ["board", "Board", "grid"],
              ["table", "Table", "table"],
              ["calendar", "Calendar", "calendar"],
              ["timeline", "Timeline", "rows"],
              ["chat", "Chat", "chat"],
              ["docs", "Docs", "list"],
            ] as const
          ).map(([v, l, ic]) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap", view === v ? "bg-ink text-white" : "text-ink-soft hover:bg-sunken")}
            >
              <Icon name={ic} size={14} /> {tr(l)}
            </button>
          ))}
        </div>
        <FilterBtn on={who === "me"} onClick={() => setWho(who === "me" ? "" : "me")}>
          <Avatar user={s.me} size={18} /> {tr("My cards")}
        </FilterBtn>
        <select value={who && who !== "me" ? who : ""} onChange={(e) => setWho(e.target.value)} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-ink-soft">
          <option value="">{tr("Anyone")}</option>
          {board.memberIds.map((m) => (
            <option key={m} value={m}>
              {userById(m)?.name}
            </option>
          ))}
        </select>
        <select value={label} onChange={(e) => setLabel(e.target.value)} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-ink-soft">
          <option value="">{tr("All labels")}</option>
          {s.labels.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <FilterBtn on={due === "overdue"} onClick={() => setDue(due === "overdue" ? "" : "overdue")}>
          {tr("Overdue")}
        </FilterBtn>
        <FilterBtn on={due === "week"} onClick={() => setDue(due === "week" ? "" : "week")}>
          {tr("Due soon")}
        </FilterBtn>
        {filtering && (
          <button onClick={() => (setWho(""), setLabel(""), setDue(""))} className="text-xs font-semibold text-brand hover:underline">
            {tr("Clear filters")}
          </button>
        )}
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-2">
          {requests.length > 0 && (
            <span className="rounded-full bg-high-soft px-2.5 py-1 text-xs font-semibold text-high">
              {tr(requests.length > 1 ? "{n} new client requests" : "{n} new client request", { n: requests.length })}
            </span>
          )}
          {s.can("create_tasks") && (
            <button onClick={() => setQuickAdd(true)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand px-2.5 text-xs font-semibold text-white hover:bg-brand-strong">
              <Icon name="sparkle" size={14} /> {tr("AI quick-add")}
            </button>
          )}
          {(s.me.role === "admin" || s.me.role === "member") && <ProjectTools board={board} />}
          <FilterBtn on={showArchive} onClick={() => setShowArchive((v) => !v)}>
            <Icon name="archive" size={14} /> {tr("Archive ({n})", { n: archived.length })}
          </FilterBtn>
        </div>
      </div>

      {showArchive && (
        <div className="mb-4 rounded-2xl border border-line bg-surface p-4">
          <p className="mb-2 text-sm font-semibold">{tr("Archived cards")}</p>
          {archived.length === 0 ? (
            <p className="text-sm text-muted">{tr("Nothing archived. Archived cards can always be restored.")}</p>
          ) : (
            <ul className="divide-y divide-line">
              {archived.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="flex-1">{c.title}</span>
                  <button onClick={() => s.archiveCard(c.id, false)} className="text-xs font-semibold text-brand hover:underline">
                    {tr("Restore")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {view === "board" && <Kanban boardId={board.id} onOpen={open} dim={filtering ? dim : undefined} />}
      {view === "table" && <TableView cards={visibleCards} onOpen={open} canEdit={s.me.role !== "viewer"} boardId={board.id} />}
      {view === "calendar" && <CalendarView cards={visibleCards} onOpen={open} />}
      {view === "timeline" && <TimelineView cards={visibleCards} onOpen={open} />}
      {view === "chat" && <ProjectChat board={board} />}
      {view === "docs" && <ProjectDocs board={board} />}
      <CardModal cardId={openId} onClose={() => open(null)} />
      {quickAdd && <QuickAdd board={board} onClose={() => setQuickAdd(false)} />}
    </div>
  );
}

function FilterBtn({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold", on ? "border-brand bg-brand-soft text-brand-strong" : "border-line bg-surface text-ink-soft hover:border-line-strong")}>
      {children}
    </button>
  );
}
