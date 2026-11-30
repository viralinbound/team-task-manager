"use client";

import { useMemo, useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { cn } from "@/lib/format";
import { Button, Icon, PageHeader } from "@/components/ui";
import { hm } from "@/components/TaskExtras";
import { CardModal } from "@/components/CardModal";
import { loc, tr } from "@/lib/i18n";

const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Weekly timesheet: hours per task per day for one person (admins can pick anyone), with CSV export. */
export default function TimesheetsPage() {
  const s = useStore();
  const { boardById, clientById, userById } = useHelpers();
  const isAdmin = s.me.role === "admin";
  const [who, setWho] = useState(s.me.id);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [monday, setMonday] = useState(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  });
  const days = Array.from({ length: 7 }, (_, i) => new Date(monday.getTime() + i * DAY));
  const from = iso(days[0]);
  const to = iso(days[6]);
  const person = isAdmin ? who : s.me.id;

  const entries = useMemo(() => s.timeEntries.filter((e) => e.userId === person && e.spentOn >= from && e.spentOn <= to), [s.timeEntries, person, from, to]);
  const rows = useMemo(() => {
    const byCard = new Map<string, number[]>();
    entries.forEach((e) => {
      const arr = byCard.get(e.cardId) ?? Array(7).fill(0);
      arr[days.findIndex((d) => iso(d) === e.spentOn)] += e.minutes;
      byCard.set(e.cardId, arr);
    });
    return [...byCard.entries()].map(([cardId, mins]) => ({ card: s.cards.find((c) => c.id === cardId), cardId, mins, total: mins.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, s.cards, from]);
  const dayTotals = days.map((_, i) => rows.reduce((n, r) => n + r.mins[i], 0));
  const total = dayTotals.reduce((a, b) => a + b, 0);

  const exportCsv = () => {
    const name = userById(person)?.name ?? "";
    const lines = [["Person", "Date", "Client", "Project", "Task", "Minutes", "Hours", "Note"]];
    entries
      .slice()
      .sort((a, b) => a.spentOn.localeCompare(b.spentOn))
      .forEach((e) => {
        const c = s.cards.find((x) => x.id === e.cardId);
        const b = boardById(e.boardId);
        lines.push([name, e.spentOn, clientById(b?.clientId)?.name ?? "Internal", b?.name ?? "", c?.title ?? "(deleted task)", String(e.minutes), (e.minutes / 60).toFixed(2), e.note]);
      });
    const csv = lines.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `timesheet-${name.replace(/\s+/g, "-").toLowerCase()}-${from}.csv`;
    a.click();
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow={tr("Time")} title={tr("Timesheets")} sub={tr("Hours logged per task per day. Log time from the Time section inside any task.")}>
        {isAdmin && (
          <select value={who} onChange={(e) => setWho(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium">
            {s.users
              .filter((u) => u.role === "admin" || u.role === "member")
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        )}
        <Button variant="outline" onClick={exportCsv} disabled={!entries.length}>
          <Icon name="download" size={16} /> {tr("Export CSV")}
        </Button>
      </PageHeader>

      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => setMonday(new Date(monday.getTime() - 7 * DAY))} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface hover:bg-canvas" aria-label={tr("Previous week")}>
          <Icon name="prev" size={16} />
        </button>
        <p className="text-sm font-semibold">
          {days[0].toLocaleDateString(loc(), { day: "numeric", month: "short" })} – {days[6].toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" })}
        </p>
        <button onClick={() => setMonday(new Date(monday.getTime() + 7 * DAY))} className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-surface hover:bg-canvas" aria-label={tr("Next week")}>
          <Icon name="next" size={16} />
        </button>
        <span className="ml-auto text-sm text-muted">
          {tr("Total")} <b className="text-ink">{hm(total) || "0m"}</b>
        </span>
      </div>

      <div className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] text-faint">
              <th className="px-4 py-2 text-left font-semibold tracking-wide uppercase">{tr("Task")}</th>
              {days.map((d) => (
                <th key={iso(d)} className={cn("w-16 px-1 py-2 font-medium", (d.getDay() === 0 || d.getDay() === 6) && "bg-canvas/60")}>
                  <div>{d.toLocaleDateString(loc(), { weekday: "short" })}</div>
                  <div className="font-semibold">{d.getDate()}</div>
                </th>
              ))}
              <th className="w-20 px-3 py-2 text-right font-semibold">{tr("Total")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-muted">
                  {tr("No time logged this week.")}
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.cardId} className="hover:bg-canvas/40">
                <td className="max-w-[20rem] px-4 py-2">
                  <button onClick={() => r.card && setOpenCard(r.cardId)} className="block w-full text-left">
                    <span className="block truncate font-medium">{r.card?.title ?? tr("(deleted task)")}</span>
                    <span className="block truncate text-[11px] text-muted">{r.card ? `${clientById(boardById(r.card.boardId)?.clientId)?.name ?? tr("Internal")} · ${boardById(r.card.boardId)?.name}` : ""}</span>
                  </button>
                </td>
                {r.mins.map((m, i) => (
                  <td key={i} className={cn("px-1 text-center text-xs", m ? "font-semibold" : "text-faint", (days[i].getDay() === 0 || days[i].getDay() === 6) && "bg-canvas/60")}>
                    {m ? hm(m) : "–"}
                  </td>
                ))}
                <td className="px-3 text-right text-xs font-bold">{hm(r.total)}</td>
              </tr>
            ))}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr className="border-t border-line-strong text-xs font-bold">
                <td className="px-4 py-2">{tr("Day total")}</td>
                {dayTotals.map((m, i) => (
                  <td key={i} className="px-1 text-center">
                    {m ? hm(m) : "–"}
                  </td>
                ))}
                <td className="px-3 text-right">{hm(total)}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <CardModal cardId={openCard} onClose={() => setOpenCard(null)} />
    </div>
  );
}
