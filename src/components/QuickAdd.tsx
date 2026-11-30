"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Board, Priority } from "@/lib/types";
import { cn, PRIORITY } from "@/lib/format";
import { Avatar, Button, Icon, inputCls, Modal } from "./ui";
import { loc, tr } from "@/lib/i18n";

type Draft = {
  title: string;
  description: string;
  listId: string | null;
  assigneeIds: string[];
  due: string | null;
  priority: Priority;
  labelIds: string[];
  subtasks: string[];
  keep: boolean;
};

const EXAMPLES = {
  quick: "Priya to finish the homepage mockup by Friday, urgent. Rahul set up hosting next week. Ask Rohit for the new showroom photos",
  notes: `Call with Sharma Interiors, 28 Nov
- Rohit wants the gallery page live before the Diwali sale
- Kabir will redo the logo in 3 colours by Wednesday
- Dev to send the revised quote to Rohit tomorrow
- Sneha: contact form should also send a WhatsApp alert
- Next review call on 5 Dec`,
};

/** AI quick-add: type or paste, review the drafts, then create them as real tasks. */
export function QuickAdd({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const [mode, setMode] = useState<"quick" | "notes">("quick");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [drafts, setDrafts] = useState<Draft[] | null>(null);

  const lists = s.lists.filter((l) => l.boardId === board.id);
  const workList = lists.find((l) => !l.kind) ?? lists[0];
  const people = s.users.filter((u) => board.memberIds.includes(u.id) && u.role !== "client");
  const kept = drafts?.filter((d) => d.keep && d.title.trim()) ?? [];

  const generate = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      const now = new Date();
      const res = await fetch("/api/ai/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.trim(),
          mode,
          today: now.toLocaleDateString("en-CA"),
          weekday: now.toLocaleDateString(loc(), { weekday: "long" }),
          project: board.name,
          lists: lists.map((l) => ({ id: l.id, name: l.name })),
          people: people.map((p) => ({ id: p.id, name: p.name, title: p.title })),
          labels: s.labels.map((l) => ({ id: l.id, name: l.name })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || tr("Something went wrong. Please try again."));
      setDrafts((body.tasks as Omit<Draft, "keep">[]).map((t) => ({ ...t, keep: true })));
      setNote(body.note ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const update = (i: number, patch: Partial<Draft>) => setDrafts((d) => d!.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const add = () => {
    kept.forEach((d) =>
      s.addCard(board.id, d.listId ?? workList.id, d.title.trim(), {
        description: d.description,
        assigneeIds: d.assigneeIds,
        due: d.due ?? undefined,
        priority: d.priority,
        labels: d.labelIds,
        checklist: d.subtasks.map((t, i) => ({ id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`, text: t, done: false })),
        clientVisible: !!board.clientId,
      }),
    );
    onClose();
  };

  return (
    <Modal open onClose={onClose} label={tr("AI quick-add")} width="max-w-3xl">
      <div className="flex items-start justify-between border-b border-line px-6 pt-6 pb-4">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold">
            <Icon name="sparkle" className="text-brand" /> {tr("AI quick-add")}
          </h2>
          <p className="mt-1 text-sm text-muted">{tr("Write tasks the way you'd say them, or paste meeting notes. You'll check everything before it's added to “{name}”.", { name: board.name })}</p>
        </div>
        <button onClick={onClose} className="rounded-lg p-2 text-muted hover:bg-sunken" aria-label={tr("Close")}>
          <Icon name="x" />
        </button>
      </div>

      <div className="max-h-[68vh] space-y-4 overflow-y-auto px-6 py-5">
        {!drafts ? (
          <>
            <div className="inline-flex rounded-lg border border-line bg-surface p-0.5" role="tablist">
              {(
                [
                  ["quick", "Type tasks"],
                  ["notes", "Meeting notes"],
                ] as const
              ).map(([m, l]) => (
                <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={cn("h-8 rounded-md px-3 text-xs font-semibold", mode === m ? "bg-ink text-white" : "text-ink-soft hover:bg-sunken")}>
                  {tr(l)}
                </button>
              ))}
            </div>
            <textarea
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && generate()}
              rows={mode === "notes" ? 10 : 4}
              maxLength={15000}
              placeholder={EXAMPLES[mode]}
              className={cn(inputCls, "resize-y leading-relaxed")}
            />
            <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
              <button type="button" onClick={() => setText(EXAMPLES[mode])} className="font-semibold text-brand hover:underline">
                {tr("Try the example")}
              </button>
              <span>{tr("Names, dates (“Friday”, “next week”) and words like “urgent” are understood.")}</span>
              <span className="ml-auto">{text.length.toLocaleString(loc())} / 15,000</span>
            </div>
            {error && <p className="rounded-lg bg-urgent-soft px-3 py-2 text-sm text-urgent">{error}</p>}
          </>
        ) : (
          <>
            {note && <p className="rounded-lg bg-high-soft px-3 py-2 text-sm text-high">{note}</p>}
            {drafts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">{tr("No tasks found in that text.")}</p>
            ) : (
              <ul className="space-y-2">
                {drafts.map((d, i) => (
                  <li key={i} className={cn("rounded-xl border p-3", d.keep ? "border-line" : "border-dashed border-line opacity-50")}>
                    <div className="flex items-start gap-2">
                      <input type="checkbox" checked={d.keep} onChange={(e) => update(i, { keep: e.target.checked })} className="mt-2.5 h-4 w-4 accent-[var(--color-brand)]" aria-label={tr("Include {title}", { title: d.title })} />
                      <div className="min-w-0 flex-1 space-y-2">
                        <input value={d.title} onChange={(e) => update(i, { title: e.target.value })} className={cn(inputCls, "font-semibold")} aria-label={tr("Task title")} />
                        {d.description && <p className="text-xs text-muted">{d.description}</p>}
                        <div className="grid gap-2 sm:grid-cols-4">
                          <select value={d.listId ?? workList?.id} onChange={(e) => update(i, { listId: e.target.value })} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs" aria-label={tr("Column")}>
                            {lists.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </select>
                          <select
                            value={d.assigneeIds[0] ?? ""}
                            onChange={(e) => update(i, { assigneeIds: e.target.value ? [e.target.value, ...d.assigneeIds.slice(1).filter((x) => x !== e.target.value)] : [] })}
                            className="h-8 rounded-lg border border-line bg-surface px-2 text-xs"
                            aria-label={tr("Person")}
                          >
                            <option value="">{tr("Unassigned")}</option>
                            {people.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <input type="date" value={d.due ?? ""} onChange={(e) => update(i, { due: e.target.value || null })} className="h-8 rounded-lg border border-line bg-surface px-2 text-xs" aria-label={tr("Due date")} />
                          <select value={d.priority} onChange={(e) => update(i, { priority: e.target.value as Priority })} className={cn("h-8 rounded-lg border border-line px-2 text-xs font-semibold", PRIORITY[d.priority].bg, PRIORITY[d.priority].text)} aria-label={tr("Priority")}>
                            {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                              <option key={p} value={p}>
                                {tr(PRIORITY[p].label)}
                              </option>
                            ))}
                          </select>
                        </div>
                        {(d.assigneeIds.length > 1 || d.subtasks.length > 0 || d.labelIds.length > 0) && (
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                            {d.assigneeIds.length > 1 && (
                              <span className="flex items-center gap-1">
                                {tr("also")} {d.assigneeIds.slice(1).map((id) => <Avatar key={id} user={s.users.find((u) => u.id === id)} size={18} />)}
                              </span>
                            )}
                            {d.labelIds.map((id) => {
                              const l = s.labels.find((x) => x.id === id);
                              return l ? (
                                <span key={id} className="rounded px-1.5 py-px font-semibold text-white" style={{ background: l.color }}>
                                  {l.name}
                                </span>
                              ) : null;
                            })}
                            {d.subtasks.length > 0 && <span>· {tr(d.subtasks.length === 1 ? "{n} subtask: {list}" : "{n} subtasks: {list}", { n: d.subtasks.length, list: d.subtasks.join(", ") })}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
        {drafts ? (
          <>
            <Button variant="ghost" className="mr-auto" onClick={() => setDrafts(null)}>
              {tr("← Edit text")}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              {tr("Cancel")}
            </Button>
            <Button onClick={add} disabled={!kept.length}>
              {tr(kept.length === 1 ? "Add {n} task" : "Add {n} tasks", { n: kept.length })}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose}>
              {tr("Cancel")}
            </Button>
            <Button onClick={generate} disabled={!text.trim() || busy}>
              {busy ? (
                <>
                  <Icon name="clock" size={16} /> {tr("Reading…")}
                </>
              ) : (
                <>
                  <Icon name="sparkle" size={16} /> {tr("Make tasks")}
                </>
              )}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
