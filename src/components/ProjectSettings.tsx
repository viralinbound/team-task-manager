"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import type { Board } from "@/lib/types";
import { cn } from "@/lib/format";
import { Avatar, Button, Field, Icon, inputCls, Modal } from "./ui";
import { tr } from "@/lib/i18n";

const COLORS = ["#1f6f5c", "#3f6db3", "#6d5bd0", "#b4537a", "#b7791f", "#2f7d4f", "#8a5a3b", "#c2410c"];

/** Edit everything about a project: name, client, dates, status, members, colour. Admins can delete it. */
export function ProjectSettings({ board, onClose }: { board: Board; onClose: () => void }) {
  const s = useStore();
  const router = useRouter();
  const [f, setF] = useState({
    name: board.name,
    description: board.description ?? "",
    clientId: board.clientId ?? "",
    startDate: board.startDate ?? "",
    dueDate: board.dueDate ?? "",
    status: board.status ?? "active",
    color: board.color,
    memberIds: board.memberIds,
  });
  const [confirmDelete, setConfirmDelete] = useState("");
  const staff = s.users.filter((u) => u.role === "admin" || u.role === "member");
  const taskCount = s.cards.filter((c) => c.boardId === board.id).length;

  const save = () => {
    if (!f.name.trim()) return;
    s.updateBoard(board.id, {
      name: f.name.trim().slice(0, 200),
      description: f.description.trim().slice(0, 5000) || undefined,
      clientId: f.clientId || undefined,
      startDate: f.startDate || undefined,
      dueDate: f.dueDate || undefined,
      status: f.status as Board["status"],
      color: f.color,
      memberIds: f.memberIds,
    });
    onClose();
  };

  return (
    <Modal open onClose={onClose} label={tr("Project settings")} width="max-w-2xl">
      <div className="p-6">
        <h2 className="font-display text-2xl font-semibold">{tr("Project settings")}</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Project name">
              <input value={f.name} maxLength={200} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Description">
              <textarea value={f.description} maxLength={5000} rows={3} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} />
            </Field>
          </div>
          <Field label="Client">
            <select value={f.clientId} onChange={(e) => setF({ ...f, clientId: e.target.value })} className={inputCls}>
              <option value="">{tr("Internal project")}</option>
              {s.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as NonNullable<Board["status"]> })} className={inputCls}>
              <option value="active">{tr("Active")}</option>
              <option value="on-hold">{tr("On hold")}</option>
              <option value="completed">{tr("Completed")}</option>
            </select>
          </Field>
          <Field label="Start date">
            <input type="date" value={f.startDate} max={f.dueDate || undefined} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Deadline">
            <input type="date" value={f.dueDate} min={f.startDate || undefined} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className={inputCls} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Colour">
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" onClick={() => setF({ ...f, color: c })} className={cn("h-7 w-7 rounded-full", f.color === c && "ring-2 ring-ink ring-offset-2")} style={{ background: c }} aria-label={c} />
                ))}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Members">
              <div className="flex flex-wrap gap-1.5">
                {staff.map((u) => {
                  const on = f.memberIds.includes(u.id);
                  return (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => setF({ ...f, memberIds: on ? f.memberIds.filter((x) => x !== u.id) : [...f.memberIds, u.id] })}
                      className={cn("inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-3 pl-0.5 text-xs font-medium", on ? "border-brand bg-brand-soft text-brand-strong" : "border-line text-muted")}
                    >
                      <Avatar user={u} size={22} /> {u.name}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>
        </div>

        <div className="mt-7 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button onClick={save} disabled={!f.name.trim()}>
            {tr("Save changes")}
          </Button>
        </div>

        {s.me.role === "admin" && (
          <div className="mt-8 rounded-xl border border-urgent/30 bg-urgent-soft/40 p-4">
            <p className="text-sm font-semibold text-urgent">{tr("Delete this project")}</p>
            <p className="mt-1 text-xs text-ink-soft">{tr("Deletes its {n} tasks, comments, files list, chat and docs for everyone. This can't be undone.", { n: taskCount })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <input value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder={tr("Type the project name to confirm")} className={cn(inputCls, "max-w-xs")} />
              <Button
                variant="danger"
                disabled={confirmDelete.trim() !== board.name}
                onClick={() => {
                  s.deleteBoard(board.id);
                  onClose();
                  router.push("/projects");
                }}
              >
                <Icon name="trash" size={16} /> {tr("Delete project")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
