"use client";

import { useMemo, useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { cn } from "@/lib/format";
import { Avatar, PageHeader, Panel } from "@/components/ui";
import { CardModal } from "@/components/CardModal";
import { hm } from "@/components/TaskExtras";
import { loc, tr } from "@/lib/i18n";

const DAY = 86_400_000;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Who has how much work: tasks due per person per day for the next two weeks, plus overdue and hours logged. */
export default function WorkloadPage() {
  const s = useStore();
  const { isDone, teamById } = useHelpers();
  const [team, setTeam] = useState("");
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const [openCard, setOpenCard] = useState<string | null>(null);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 14 }, (_, i) => new Date(today.getTime() + i * DAY));
  const todayIso = iso(today);
  const monday = iso(new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY));

  const people = s.users.filter((u) => (u.role === "admin" || u.role === "member") && (!team || u.teamIds.includes(team)));
  const open = useMemo(() => s.cards.filter((c) => !c.archived && !isDone(c)), [s.cards, isDone]);

  const rows = people
    .map((u) => {
      const mine = open.filter((c) => c.assigneeIds.includes(u.id));
      const perDay = days.map((d) => mine.filter((c) => c.due === iso(d)));
      const overdue = mine.filter((c) => c.due && c.due < todayIso);
      const minutes = s.timeEntries.filter((e) => e.userId === u.id && e.spentOn >= monday).reduce((n, e) => n + e.minutes, 0);
      return { u, mine, perDay, overdue, minutes };
    })
    .sort((a, b) => b.mine.length - a.mine.length);
  const max = Math.max(3, ...rows.flatMap((r) => r.perDay.map((d) => d.length)));
  const tone = (n: number) => (n === 0 ? "" : n / max > 0.66 ? "bg-urgent text-white" : n / max > 0.33 ? "bg-high-soft text-high" : "bg-brand-soft text-brand-strong");

  const person = rows.find((r) => r.u.id === openPerson);

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow={tr("Team")} title={tr("Workload")} sub={tr("Tasks due per person per day for the next two weeks. Darker means busier.")}>
        <select value={team} onChange={(e) => setTeam(e.target.value)} className="h-9 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium">
          <option value="">{tr("All teams")}</option>
          {s.teams.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </PageHeader>

      <div className="scroll-thin overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] text-faint">
              <th className="px-4 py-2 text-left font-semibold tracking-wide uppercase">{tr("Person")}</th>
              <th className="px-2 py-2 font-semibold">{tr("Open")}</th>
              <th className="px-2 py-2 font-semibold">{tr("Overdue")}</th>
              {days.map((d) => (
                <th key={iso(d)} className={cn("px-1 py-2 font-medium", (d.getDay() === 0 || d.getDay() === 6) && "bg-canvas/60", iso(d) === todayIso && "text-brand")}>
                  <div>{d.toLocaleDateString(loc(), { weekday: "narrow" })}</div>
                  <div className="font-semibold">{d.getDate()}</div>
                </th>
              ))}
              <th className="px-3 py-2 font-semibold">{tr("Logged this week")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.u.id} className="hover:bg-canvas/40">
                <td className="px-4 py-2">
                  <button onClick={() => setOpenPerson(r.u.id)} className="flex items-center gap-2.5 text-left">
                    <Avatar user={r.u} size={28} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{r.u.name}</span>
                      <span className="block truncate text-[11px] text-muted">{r.u.teamIds.map((t) => teamById(t)?.name).filter(Boolean).join(", ") || r.u.title}</span>
                    </span>
                  </button>
                </td>
                <td className="px-2 text-center font-semibold">{r.mine.length}</td>
                <td className={cn("px-2 text-center font-semibold", r.overdue.length ? "text-urgent" : "text-faint")}>{r.overdue.length || "–"}</td>
                {r.perDay.map((list, i) => (
                  <td key={i} className={cn("px-0.5 py-1 text-center", (days[i].getDay() === 0 || days[i].getDay() === 6) && "bg-canvas/60")}>
                    <span className={cn("mx-auto grid h-7 w-7 place-items-center rounded-md text-xs font-semibold", tone(list.length))} title={list.map((c) => c.title).join("\n")}>
                      {list.length || ""}
                    </span>
                  </td>
                ))}
                <td className="px-3 text-center text-xs font-semibold text-muted">{r.minutes ? hm(r.minutes) : "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {person && (
        <Panel title={tr("{name}: open tasks", { name: person.u.name })} className="mt-6" action={<button onClick={() => setOpenPerson(null)} className="text-xs font-semibold text-brand hover:underline">{tr("Close")}</button>}>
          <ul className="divide-y divide-line">
            {[...person.mine]
              .sort((a, b) => (a.due ?? "9").localeCompare(b.due ?? "9"))
              .map((c) => (
                <li key={c.id}>
                  <button onClick={() => setOpenCard(c.id)} className="flex w-full items-center gap-3 px-5 py-2.5 text-left hover:bg-canvas/60">
                    <span className="min-w-0 flex-1 truncate text-sm">{c.title}</span>
                    <span className="text-xs text-muted">{s.boards.find((b) => b.id === c.boardId)?.name}</span>
                    <span className={cn("w-20 text-right text-xs", c.due && c.due < todayIso ? "font-semibold text-urgent" : "text-muted")}>{c.due ? new Date(`${c.due}T00:00:00`).toLocaleDateString(loc(), { day: "numeric", month: "short" }) : tr("No date")}</span>
                  </button>
                </li>
              ))}
          </ul>
        </Panel>
      )}
      <CardModal cardId={openCard} onClose={() => setOpenCard(null)} />
    </div>
  );
}
