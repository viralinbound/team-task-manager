"use client";

import { useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { cn } from "@/lib/format";
import { Button, Icon, Panel } from "./ui";
import { tr } from "@/lib/i18n";

type Risk = { level: "high" | "medium" | "low"; about: string; title: string; why: string; action: string };

/** Admin dashboard panel: asks Claude where things are likely to slip, from a summary of the workspace. */
export function RiskCheck() {
  const s = useStore();
  const { isDone, clientById } = useHelpers();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ summary: string; risks: Risk[] } | null>(null);

  const run = async () => {
    setBusy(true);
    setError("");
    const today = new Date().toLocaleDateString("en-CA");
    const week = new Date(Date.now() + 7 * 86_400_000).toLocaleDateString("en-CA");
    const monday = (() => {
      const d = new Date();
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return d.toLocaleDateString("en-CA");
    })();
    const approval = new Set(s.lists.filter((l) => l.kind === "approval").map((l) => l.id));
    const projects = s.boards
      .filter((b) => b.status !== "completed")
      .map((b) => {
        const cards = s.cards.filter((c) => c.boardId === b.id && !c.archived);
        const open = cards.filter((c) => !isDone(c));
        const waiting = open.filter((c) => approval.has(c.listId));
        const oldest = waiting.map((c) => c.history.find((h) => /moved this to/.test(h.text))?.at ?? c.createdAt).sort()[0];
        return {
          name: b.name,
          client: clientById(b.clientId)?.name ?? "Internal",
          deadline: b.dueDate ?? null,
          status: b.status ?? "active",
          open: open.length,
          done: cards.length - open.length,
          overdue: open.filter((c) => c.due && c.due < today).length,
          dueThisWeek: open.filter((c) => c.due && c.due >= today && c.due <= week).length,
          unassigned: open.filter((c) => !c.assigneeIds.length && !c.teamId).length,
          waitingOnClient: waiting.length,
          waitingDays: oldest ? Math.floor((Date.now() - new Date(oldest).getTime()) / 86_400_000) : 0,
          hoursLogged: Math.round(s.timeEntries.filter((e) => e.boardId === b.id).reduce((n, e) => n + e.minutes, 0) / 6) / 10,
          budgetHours: s.projectBudgets.find((x) => x.id === b.id)?.budgetHours ?? null,
        };
      });
    const people = s.users
      .filter((u) => u.role === "admin" || u.role === "member")
      .map((u) => {
        const open = s.cards.filter((c) => !c.archived && !isDone(c) && c.assigneeIds.includes(u.id));
        return {
          name: u.name,
          open: open.length,
          overdue: open.filter((c) => c.due && c.due < today).length,
          dueThisWeek: open.filter((c) => c.due && c.due >= today && c.due <= week).length,
          hoursThisWeek: Math.round(s.timeEntries.filter((e) => e.userId === u.id && e.spentOn >= monday).reduce((n, e) => n + e.minutes, 0) / 6) / 10,
        };
      });
    try {
      const res = await fetch("/api/ai/risks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ today, projects, people }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || tr("Something went wrong."));
      setResult(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title={tr("AI risk check")}
      action={
        <Button size="sm" variant="outline" onClick={run} disabled={busy}>
          <Icon name={busy ? "clock" : "sparkle"} size={14} /> {busy ? tr("Checking…") : result ? tr("Check again") : tr("Run check")}
        </Button>
      }
    >
      <div className="space-y-3 p-5">
        {!result && !error && <p className="text-sm text-muted">{tr("Claude reads a summary of every active project and person (counts and dates only, no task text) and lists what is most likely to slip in the next two weeks, with a next step for each.")}</p>}
        {error && <p className="rounded-lg bg-urgent-soft px-3 py-2 text-sm text-urgent">{error}</p>}
        {result && (
          <>
            <p className="text-sm">{result.summary}</p>
            {result.risks.length === 0 && <p className="text-sm text-ok">{tr("No risks found. Everything looks on track.")}</p>}
            <ul className="space-y-2">
              {result.risks.map((r, i) => (
                <li key={i} className="rounded-xl border border-line p-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <span className={cn("rounded px-1.5 py-px text-[10px] font-bold uppercase", r.level === "high" ? "bg-urgent text-white" : r.level === "medium" ? "bg-high-soft text-high" : "bg-sunken text-muted")}>{r.level === "high" ? tr("High") : r.level === "medium" ? tr("Medium") : tr("Low")}</span>
                    {r.title}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    <b className="text-ink-soft">{r.about}:</b> {r.why}
                  </p>
                  <p className="mt-1.5 text-xs">
                    <span className="font-semibold text-brand">{tr("Do:")}</span> {r.action}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Panel>
  );
}
