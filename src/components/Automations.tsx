"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Automation, AutomationAction, Board, Priority } from "@/lib/types";
import { cn, PRIORITY } from "@/lib/format";
import { Button, Icon, inputCls, Modal } from "./ui";
import { tr } from "@/lib/i18n";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `r-${Math.random().toString(36).slice(2)}`);

const ACTIONS: { type: AutomationAction["type"]; label: string }[] = [
  { type: "assign", label: "Assign a person" },
  { type: "notify", label: "Notify a person" },
  { type: "priority", label: "Set priority" },
  { type: "label", label: "Add a label" },
  { type: "move", label: "Move to column" },
  { type: "due_in", label: "Set due date in … days" },
  { type: "share", label: "Show / hide from client" },
];

/** "When X happens to a task, do Y" rules for one project. */
export function AutomationsModal({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const lists = s.lists.filter((l) => l.boardId === board.id);
  const people = s.users.filter((u) => board.memberIds.includes(u.id) && u.role !== "client");
  const [rules, setRules] = useState<Automation[]>(board.automations ?? []);

  const blankAction = (type: AutomationAction["type"]): AutomationAction => {
    switch (type) {
      case "assign":
      case "notify":
        return { type, userId: people[0]?.id ?? "" };
      case "priority":
        return { type, value: "high" };
      case "label":
        return { type, labelId: s.labels[0]?.id ?? "" };
      case "move":
        return { type, listId: lists[0]?.id ?? "" };
      case "due_in":
        return { type, days: 2 };
      case "share":
        return { type, value: true };
    }
  };

  const update = (id: string, patch: Partial<Automation>) => setRules((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const setAction = (rule: Automation, i: number, a: AutomationAction) => update(rule.id, { actions: rule.actions.map((x, j) => (j === i ? a : x)) });

  const describe = (r: Automation) => {
    const n = r.actions.length;
    if (r.trigger.type === "created") return tr(n > 1 ? "When a task is created, run {n} steps." : "When a task is created, run {n} step.", { n });
    const list = lists.find((l) => l.id === (r.trigger as { listId: string }).listId)?.name ?? "?";
    return tr(n > 1 ? "When a task moves to {list}, run {n} steps." : "When a task moves to {list}, run {n} step.", { list, n });
  };

  const sel = "h-8 rounded-lg border border-line bg-surface px-2 text-xs";

  return (
    <Modal open onClose={onClose} label={tr("Automations")} width="max-w-3xl">
      <div className="border-b border-line px-6 pt-6 pb-4">
        <h2 className="font-display text-2xl font-semibold">{tr("Automations")}</h2>
        <p className="mt-1 text-sm text-muted">{tr("Rules that do routine steps for you on “{name}”. They run when someone moves or creates a task, and each run is noted in the task's history.", { name: board.name })}</p>
      </div>

      <div className="max-h-[62vh] space-y-3 overflow-y-auto px-6 py-5">
        {rules.length === 0 && <p className="text-sm text-muted">{tr("No rules yet. Example: when a task moves to “Client Approval”, assign the account manager and notify the founder.")}</p>}
        {rules.map((r) => (
          <div key={r.id} className={cn("rounded-xl border p-4", r.enabled ? "border-line" : "border-dashed border-line opacity-60")}>
            <div className="flex items-center gap-2">
              <input value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} className={cn(inputCls, "h-9 font-semibold")} aria-label={tr("Rule name")} />
              <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold">
                <input type="checkbox" checked={r.enabled} onChange={(e) => update(r.id, { enabled: e.target.checked })} className="accent-[var(--color-brand)]" /> {tr("On")}
              </label>
              <button onClick={() => confirm(tr("Delete the rule “{name}”?", { name: r.name })) && setRules((x) => x.filter((y) => y.id !== r.id))} className="rounded p-1 text-faint hover:text-urgent" aria-label={tr("Delete rule")}>
                <Icon name="x" size={16} />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-ink-soft">{tr("When")}</span>
              <select
                value={r.trigger.type === "created" ? "created" : r.trigger.listId}
                onChange={(e) => update(r.id, { trigger: e.target.value === "created" ? { type: "created" } : { type: "moved", listId: e.target.value } })}
                className={sel}
                aria-label={tr("Trigger")}
              >
                <option value="created">{tr("a task is created")}</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {tr("a task moves to {list}", { list: l.name })}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-2 space-y-1.5">
              {r.actions.map((a, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="w-10 font-semibold text-ink-soft">{i === 0 ? tr("then") : tr("and")}</span>
                  <select value={a.type} onChange={(e) => setAction(r, i, blankAction(e.target.value as AutomationAction["type"]))} className={sel} aria-label={tr("Action")}>
                    {ACTIONS.map((x) => (
                      <option key={x.type} value={x.type}>
                        {tr(x.label)}
                      </option>
                    ))}
                  </select>
                  {(a.type === "assign" || a.type === "notify") && (
                    <select value={a.userId} onChange={(e) => setAction(r, i, { ...a, userId: e.target.value })} className={sel} aria-label={tr("Person")}>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {a.type === "priority" && (
                    <select value={a.value} onChange={(e) => setAction(r, i, { ...a, value: e.target.value as Priority })} className={sel} aria-label={tr("Priority")}>
                      {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                        <option key={p} value={p}>
                          {tr(PRIORITY[p].label)}
                        </option>
                      ))}
                    </select>
                  )}
                  {a.type === "label" && (
                    <select value={a.labelId} onChange={(e) => setAction(r, i, { ...a, labelId: e.target.value })} className={sel} aria-label={tr("Label")}>
                      {s.labels.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {a.type === "move" && (
                    <select value={a.listId} onChange={(e) => setAction(r, i, { ...a, listId: e.target.value })} className={sel} aria-label={tr("Column")}>
                      {lists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {a.type === "due_in" && (
                    <input type="number" min={0} max={365} value={a.days} onChange={(e) => setAction(r, i, { ...a, days: Math.max(0, Math.min(365, Number(e.target.value) || 0)) })} className={cn(sel, "w-20")} aria-label={tr("Days")} />
                  )}
                  {a.type === "share" && (
                    <select value={a.value ? "show" : "hide"} onChange={(e) => setAction(r, i, { ...a, value: e.target.value === "show" })} className={sel} aria-label={tr("Client visibility")}>
                      <option value="show">{tr("show to client")}</option>
                      <option value="hide">{tr("hide from client")}</option>
                    </select>
                  )}
                  {r.actions.length > 1 && (
                    <button onClick={() => update(r.id, { actions: r.actions.filter((_, j) => j !== i) })} className="text-faint hover:text-urgent" aria-label={tr("Remove action")}>
                      <Icon name="x" size={14} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={() => update(r.id, { actions: [...r.actions, blankAction("notify")] })} className="ml-12 text-xs font-semibold text-brand hover:underline">
                {tr("+ Add another step")}
              </button>
            </div>
            <p className="mt-2 text-[11px] text-faint">{describe(r)}</p>
          </div>
        ))}

        <button
          onClick={() =>
            setRules((r) => [
              ...r,
              {
                id: newId(),
                name: "New rule",
                enabled: true,
                trigger: { type: "moved", listId: (lists.find((l) => l.kind === "approval") ?? lists[0])?.id ?? "" },
                actions: [blankAction("notify")],
              },
            ])
          }
          className="w-full rounded-xl border border-dashed border-line-strong py-3 text-sm font-semibold text-muted hover:border-brand hover:text-brand"
        >
          {tr("+ Add a rule")}
        </button>
      </div>

      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" onClick={onClose}>
          {tr("Cancel")}
        </Button>
        <Button
          onClick={() => {
            s.setAutomations(
              board.id,
              rules.map((r) => ({ ...r, name: r.name.trim() || "Rule" })),
            );
            onClose();
          }}
        >
          {tr("Save rules")}
        </Button>
      </div>
    </Modal>
  );
}
