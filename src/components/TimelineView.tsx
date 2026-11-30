"use client";

import { useMemo, useState } from "react";
import { useHelpers } from "@/lib/store";
import type { Card } from "@/lib/types";
import { cn, PRIORITY } from "@/lib/format";
import { AvatarStack, Icon } from "./ui";
import { loc, tr } from "@/lib/i18n";

const DAY = 86_400_000;
const DAYS = 42; // six weeks on screen
const COL = 30; // px per day
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s: string) => new Date(`${s}T00:00:00`);
const dot: Record<string, string> = { urgent: "bg-urgent", high: "bg-high", medium: "bg-brand", low: "bg-line-strong" };

/**
 * Gantt-style timeline: one row per task, a bar from its start date to its due date.
 * Tasks with only a due date show a single-day bar. Set start dates in the task's sidebar.
 */
export function TimelineView({ cards, onOpen }: { cards: Card[]; onOpen: (id: string) => void }) {
  const { isDone, userById, listById } = useHelpers();
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7); // Monday of last week
    return d;
  });
  const today = iso(new Date());
  const days = Array.from({ length: DAYS }, (_, i) => new Date(from.getTime() + i * DAY));
  const end = days[DAYS - 1];

  const rows = useMemo(
    () =>
      cards
        .filter((c) => c.due || c.start)
        .map((c) => {
          const s = parse(c.start ?? c.due!);
          const e = parse(c.due ?? c.start!);
          return { c, s: s <= e ? s : e, e: s <= e ? e : s };
        })
        .sort((a, b) => a.s.getTime() - b.s.getTime() || a.e.getTime() - b.e.getTime()),
    [cards],
  );
  const undated = cards.length - rows.length;
  const visible = rows.filter((r) => r.e >= from && r.s <= end);
  const shift = (weeks: number) => setFrom(new Date(from.getTime() + weeks * 7 * DAY));

  return (
    <div className="rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="font-display text-lg font-semibold">
          {from.toLocaleDateString(loc(), { day: "numeric", month: "short" })} – {end.toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" })}
        </h2>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={() => shift(-2)} className="grid h-8 w-8 place-items-center rounded-lg border border-line hover:bg-canvas" aria-label={tr("Earlier")}>
            <Icon name="prev" size={16} />
          </button>
          <button
            onClick={() => {
              const d = new Date();
              d.setHours(0, 0, 0, 0);
              d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - 7);
              setFrom(d);
            }}
            className="h-8 rounded-lg border border-line px-3 text-xs font-semibold hover:bg-canvas"
          >
            {tr("Today")}
          </button>
          <button onClick={() => shift(2)} className="grid h-8 w-8 place-items-center rounded-lg border border-line hover:bg-canvas" aria-label={tr("Later")}>
            <Icon name="next" size={16} />
          </button>
        </div>
      </div>

      <div className="scroll-thin overflow-x-auto">
        <div style={{ width: 240 + DAYS * COL }}>
          {/* day header */}
          <div className="sticky top-0 flex border-b border-line bg-surface text-[10px] text-faint">
            <div className="w-60 shrink-0 px-4 py-2 font-semibold tracking-wide uppercase">{tr("Task")}</div>
            {days.map((d) => (
              <div key={iso(d)} style={{ width: COL }} className={cn("shrink-0 border-l border-line/60 py-1 text-center", (d.getDay() === 0 || d.getDay() === 6) && "bg-canvas/60", iso(d) === today && "bg-brand-soft font-bold text-brand")}>
                {d.getDate() === 1 || d.getDay() === 1 ? <div className="font-semibold">{d.toLocaleDateString(loc(), { month: "short" })}</div> : <div>&nbsp;</div>}
                {d.getDate()}
              </div>
            ))}
          </div>

          {visible.length === 0 && <p className="px-4 py-8 text-sm text-muted">{tr("No tasks with dates in these six weeks.")}</p>}
          {visible.map(({ c, s, e }) => {
            const startIdx = Math.max(0, Math.round((s.getTime() - from.getTime()) / DAY));
            const endIdx = Math.min(DAYS - 1, Math.round((e.getTime() - from.getTime()) / DAY));
            const done = isDone(c);
            const late = !done && c.due && c.due < today;
            return (
              <div key={c.id} className="group flex border-b border-line/60 hover:bg-canvas/40">
                <button onClick={() => onOpen(c.id)} className="flex w-60 shrink-0 items-center gap-2 px-4 py-2 text-left">
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", dot[c.priority])} title={tr(PRIORITY[c.priority].label)} />
                  <span className="min-w-0">
                    <span className={cn("block truncate text-sm font-medium", done && "text-muted line-through")}>{c.title}</span>
                    <span className="block truncate text-[11px] text-faint">{listById(c.listId)?.name}</span>
                  </span>
                </button>
                <div className="relative" style={{ width: DAYS * COL }}>
                  <div className="absolute inset-y-0 border-l-2 border-brand/40" style={{ left: Math.round((parse(today).getTime() - from.getTime()) / DAY) * COL + COL / 2 }} />
                  <button
                    onClick={() => onOpen(c.id)}
                    title={`${c.title}: ${c.start ? `${c.start} → ` : ""}${c.due ?? ""}`}
                    style={{ left: startIdx * COL + 2, width: (endIdx - startIdx + 1) * COL - 4 }}
                    className={cn(
                      "absolute top-1/2 flex h-6 -translate-y-1/2 items-center gap-1 overflow-hidden rounded-md px-1.5 text-[11px] font-semibold text-white shadow-sm",
                      done ? "bg-ok/70" : late ? "bg-urgent" : c.priority === "low" ? "bg-ink-soft/60" : "bg-brand",
                    )}
                  >
                    <span className="truncate">{c.title}</span>
                    <span className="ml-auto shrink-0">
                      <AvatarStack users={c.assigneeIds.map(userById)} size={16} max={2} />
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="border-t border-line px-4 py-2 text-[11px] text-faint">
        {rows.length - visible.length > 0 && `${tr(rows.length - visible.length > 1 ? "{n} dated tasks are outside these weeks." : "{n} dated task is outside these weeks.", { n: rows.length - visible.length })} `}
        {undated > 0 && `${tr(undated > 1 ? "{n} tasks have no dates." : "{n} task has no dates.", { n: undated })} `}
        {tr("Add a start date in a task to stretch its bar.")}
      </p>
    </div>
  );
}
