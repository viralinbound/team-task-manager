"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Board, FieldDef, FieldType } from "@/lib/types";
import { Button, Field, Icon, inputCls, Modal } from "./ui";
import { AutomationsModal } from "./Automations";
import { ProjectSettings } from "./ProjectSettings";
import { tr } from "@/lib/i18n";

const TYPES: [FieldType, string][] = [
  ["text", "Text"],
  ["number", "Number"],
  ["date", "Date"],
  ["select", "Choice list"],
  ["checkbox", "Yes / no"],
];
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `f-${Math.random().toString(36).slice(2)}`);

/** "⋯" menu on a project: custom fields and save-as-template. Staff only. */
export function ProjectTools({ board }: { board: Board }) {
  const [open, setOpen] = useState(false);
  const [modal, setModal] = useState<"settings" | "fields" | "template" | "automations" | "budget" | null>(null);
  const s = useStore();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-semibold text-ink-soft hover:border-line-strong" aria-haspopup="menu" aria-expanded={open}>
        <Icon name="settings" size={14} /> {tr("Project tools")}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-1.5 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
          {s.can("edit_projects") && (
            <>
              <MenuItem icon="edit" label={tr("Project settings")} sub={tr("Name, client, dates, members")} onClick={() => (setModal("settings"), setOpen(false))} />
              <MenuItem icon="rows" label={tr("Custom fields")} sub={tr("{n} on this project", { n: board.fields?.length ?? 0 })} onClick={() => (setModal("fields"), setOpen(false))} />
              <MenuItem icon="sparkle" label={tr("Automations")} sub={((n) => tr(n === 1 ? "{n} rule on" : "{n} rules on", { n }))(board.automations?.filter((a) => a.enabled).length ?? 0)} onClick={() => (setModal("automations"), setOpen(false))} />
            </>
          )}
          {s.me.role === "admin" && <MenuItem icon="clock" label={tr("Hours budget")} sub={tr("Track logged time against a budget")} onClick={() => (setModal("budget"), setOpen(false))} />}
          <MenuItem icon="folder" label={tr("Save as template")} sub={tr("Reuse these columns and tasks")} onClick={() => (setModal("template"), setOpen(false))} />
        </div>
      )}
      {modal === "settings" && <ProjectSettings board={board} onClose={() => setModal(null)} />}
      {modal === "fields" && <FieldsModal board={board} onClose={() => setModal(null)} />}
      {modal === "template" && <TemplateModal board={board} onClose={() => setModal(null)} />}
      {modal === "automations" && <AutomationsModal board={board} onClose={() => setModal(null)} />}
      {modal === "budget" && <BudgetModal board={board} onClose={() => setModal(null)} />}
    </div>
  );
}

function MenuItem({ icon, label, sub, onClick }: { icon: string; label: string; sub: string; onClick: () => void }) {
  return (
    <button role="menuitem" onClick={onClick} className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-sunken">
      <Icon name={icon} size={16} className="mt-0.5 text-brand" />
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        <span className="block text-[11px] text-muted">{sub}</span>
      </span>
    </button>
  );
}

function FieldsModal({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const [fields, setFields] = useState<FieldDef[]>(board.fields ?? []);
  const [name, setName] = useState("");
  const [type, setType] = useState<FieldType>("text");
  const [options, setOptions] = useState("");
  const update = (id: string, patch: Partial<FieldDef>) => setFields((f) => f.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <Modal open onClose={onClose} label={tr("Custom fields")} width="max-w-xl">
      <div className="border-b border-line px-6 pt-6 pb-4">
        <h2 className="font-display text-2xl font-semibold">{tr("Custom fields")}</h2>
        <p className="mt-1 text-sm text-muted">{tr("Extra details every task in “{name}” can have, such as budget, platform or go-live date. They show on each task and as columns in Table view.", { name: board.name })}</p>
      </div>
      <div className="space-y-4 px-6 py-5">
        {fields.length === 0 && <p className="text-sm text-muted">{tr("No custom fields yet.")}</p>}
        <ul className="space-y-2">
          {fields.map((f, i) => (
            <li key={f.id} className="rounded-xl border border-line p-3">
              <div className="flex items-center gap-2">
                <input value={f.name} onChange={(e) => update(f.id, { name: e.target.value })} className={inputCls} aria-label={tr("Field name")} />
                <span className="shrink-0 rounded-md bg-sunken px-2 py-1 text-[11px] font-semibold text-muted">{tr(TYPES.find(([t]) => t === f.type)?.[1] ?? "")}</span>
                <button onClick={() => i > 0 && setFields((x) => { const c = [...x]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })} disabled={i === 0} className="rounded p-1 text-faint hover:text-ink disabled:opacity-30" aria-label={tr("Move up")}>
                  ↑
                </button>
                <button onClick={() => confirm(tr("Remove “{name}”? Values already filled in on tasks are hidden.", { name: f.name })) && setFields((x) => x.filter((y) => y.id !== f.id))} className="rounded p-1 text-faint hover:text-urgent" aria-label={tr("Remove {name}", { name: f.name })}>
                  <Icon name="x" size={15} />
                </button>
              </div>
              {f.type === "select" && (
                <input
                  value={(f.options ?? []).join(", ")}
                  onChange={(e) => update(f.id, { options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) })}
                  placeholder={tr("Choices, separated by commas")}
                  className={`${inputCls} mt-2 text-xs`}
                  aria-label={tr("Choices")}
                />
              )}
            </li>
          ))}
        </ul>

        <form
          className="rounded-xl border border-dashed border-line-strong p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const opts = options.split(",").map((o) => o.trim()).filter(Boolean);
            setFields((f) => [...f, { id: newId(), name: name.trim(), type, ...(type === "select" ? { options: opts } : {}) }]);
            setName("");
            setOptions("");
          }}
        >
          <p className="mb-2 text-xs font-semibold text-ink-soft">{tr("Add a field")}</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("e.g. Budget (₹)")} className={inputCls} aria-label={tr("New field name")} />
            <select value={type} onChange={(e) => setType(e.target.value as FieldType)} className={inputCls} aria-label={tr("New field type")}>
              {TYPES.map(([v, l]) => (
                <option key={v} value={v}>
                  {tr(l)}
                </option>
              ))}
            </select>
            <Button type="submit" variant="outline">
              {tr("Add")}
            </Button>
          </div>
          {type === "select" && <input value={options} onChange={(e) => setOptions(e.target.value)} placeholder={tr("Choices, separated by commas: Instagram, Facebook, LinkedIn")} className={`${inputCls} mt-2 text-xs`} />}
        </form>
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <Button variant="ghost" onClick={onClose}>
          {tr("Cancel")}
        </Button>
        <Button
          onClick={() => {
            s.setFields(board.id, fields.filter((f) => f.name.trim()));
            onClose();
          }}
        >
          {tr("Save fields")}
        </Button>
      </div>
    </Modal>
  );
}

function TemplateModal({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const [name, setName] = useState(board.name);
  const [blurb, setBlurb] = useState("");
  const [saved, setSaved] = useState(false);
  const lists = s.lists.filter((l) => l.boardId === board.id);
  const tasks = s.cards.filter((c) => c.boardId === board.id && !c.archived && lists.find((l) => l.id === c.listId)?.kind !== "done").length;

  return (
    <Modal open onClose={onClose} label={tr("Save as template")} width="max-w-lg">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          s.saveTemplate(board.id, name.trim(), blurb.trim());
          setSaved(true);
        }}
      >
        <div className="border-b border-line px-6 pt-6 pb-4">
          <h2 className="font-display text-2xl font-semibold">{tr("Save as template")}</h2>
          <p className="mt-1 text-sm text-muted">
            {((nf) =>
              tr(
                tasks === 1
                  ? nf === 1
                    ? "Copies the {cols} columns, {tasks} open task (with subtasks, labels and priority) and {fields} custom field. People, dates, comments and files are not copied."
                    : "Copies the {cols} columns, {tasks} open task (with subtasks, labels and priority) and {fields} custom fields. People, dates, comments and files are not copied."
                  : nf === 1
                    ? "Copies the {cols} columns, {tasks} open tasks (with subtasks, labels and priority) and {fields} custom field. People, dates, comments and files are not copied."
                    : "Copies the {cols} columns, {tasks} open tasks (with subtasks, labels and priority) and {fields} custom fields. People, dates, comments and files are not copied.",
                { cols: lists.length, tasks, fields: nf },
              ))(board.fields?.length ?? 0)}
          </p>
        </div>
        <div className="space-y-4 px-6 py-5">
          {saved ? (
            <p className="rounded-xl bg-ok-soft p-4 text-sm text-ok">{tr("Saved. It now appears under “Start from” when anyone on the team creates a new project.")}</p>
          ) : (
            <>
              <Field label={tr("Template name")}>
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </Field>
              <Field label={tr("Short description (optional)")}>
                <input value={blurb} onChange={(e) => setBlurb(e.target.value)} placeholder={tr("e.g. Our standard 6-week website build")} className={inputCls} />
              </Field>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            {saved ? tr("Close") : tr("Cancel")}
          </Button>
          {!saved && <Button type="submit">{tr("Save template")}</Button>}
        </div>
      </form>
    </Modal>
  );
}

/** Hours budget for one project (internal; admins set it, the team sees usage). */
function BudgetModal({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const current = s.projectBudgets.find((b) => b.id === board.id)?.budgetHours;
  const [hours, setHours] = useState(current === undefined ? "" : String(current));
  const used = s.timeEntries.filter((e) => e.boardId === board.id).reduce((n, e) => n + e.minutes, 0) / 60;
  return (
    <Modal open onClose={onClose} label={tr("Hours budget")} width="max-w-md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = hours.trim() === "" ? undefined : Math.max(0, Number(hours));
          if (v !== undefined && Number.isNaN(v)) return;
          s.setProjectBudget(board.id, v);
          onClose();
        }}
      >
        <div className="border-b border-line px-6 pt-6 pb-4">
          <h2 className="font-display text-2xl font-semibold">{tr("Hours budget")}</h2>
          <p className="mt-1 text-sm text-muted">
            {((parts) => (
              <>
                {parts[0]}
                <b>{tr("{hours} h", { hours: used.toFixed(1) })}</b>
                {parts[1]}
              </>
            ))(tr("Team only. Logged so far on “{name}”: {hours}.", { name: board.name }).split("{hours}"))}
          </p>
        </div>
        <div className="px-6 py-5">
          <Field label={tr("Budgeted hours")} hint={tr("Leave empty for no budget")}>
            <input type="number" min={0} step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className={inputCls} />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button type="submit">{tr("Save")}</Button>
        </div>
      </form>
    </Modal>
  );
}
