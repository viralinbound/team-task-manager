"use client";

import { useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { PERMISSIONS, type Role, type User } from "@/lib/types";
import { cn, timeAgo } from "@/lib/format";
import { Avatar, Button, Chip, Field, Icon, inputCls, Modal, PageHeader, Panel } from "@/components/ui";
import { tr } from "@/lib/i18n";

const ROLE_TONE: Record<Role, string> = { admin: "bg-ink text-canvas", member: "bg-sunken text-ink-soft", client: "bg-brand-soft text-brand-strong", viewer: "bg-urgent-soft text-urgent" };
const ROLE_NAME: Record<Role, string> = { admin: "Admin", member: "Member", client: "Client", viewer: "No access" };
const COLORS = ["#6d5bd0", "#3f6db3", "#2b7a9a", "#1f6f5c", "#2f7d4f", "#b7791f", "#8a5a3b", "#b4537a", "#c2410c"];

export default function TeamPage() {
  const s = useStore();
  const { teamById, clientById, isDone } = useHelpers();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [filter, setFilter] = useState<"all" | Role>("all");
  const admin = s.me.role === "admin";
  const people = s.users.filter((u) => filter === "all" || u.role === filter);
  const known = new Set(s.users.map((u) => u.email.toLowerCase()));
  const pending = s.invites.filter((i) => !known.has(i.email.toLowerCase()));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Admin" title="Team & people" sub="Invite people, set their role and put them in teams.">
        {admin && (
          <Button onClick={() => setInviting(true)}>
            <Icon name="plus" size={16} /> {tr("Invite person")}
          </Button>
        )}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px] [&>*]:min-w-0">
        <div className="min-w-0 space-y-6">
          <Panel
            title={tr("People ({n})", { n: people.length })}
            action={
              <div className="scroll-thin flex max-w-[60%] gap-1 overflow-x-auto">
                {(["all", "admin", "member", "client", "viewer"] as const).map((r) => (
                  <button key={r} onClick={() => setFilter(r)} className={cn("shrink-0 rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap", filter === r ? "bg-ink text-canvas" : "text-muted hover:bg-sunken")}>
                    {r === "all" ? tr("All") : tr(ROLE_NAME[r])}
                  </button>
                ))}
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-[11px] tracking-wide text-faint uppercase">
                    <th className="px-5 py-2.5 font-semibold">{tr("Person")}</th>
                    <th className="px-3 py-2.5 font-semibold">{tr("Role")}</th>
                    <th className="px-3 py-2.5 font-semibold">{tr("Teams / client")}</th>
                    <th className="px-3 py-2.5 text-right font-semibold">{tr("Open tasks")}</th>
                    {admin && <th className="w-12 px-3 py-2.5" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {people.map((u) => {
                    const open = s.cards.filter((c) => !c.archived && c.assigneeIds.includes(u.id) && !isDone(c)).length;
                    const limited = u.role === "member" && Object.values(u.permissions ?? {}).some((v) => v === false);
                    const isOnline = !!s.online[u.id];
                    return (
                      <tr key={u.id}>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="relative">
                              <Avatar user={u} size={32} />
                              {isOnline && <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-ok ring-2 ring-surface" title={tr("Online now")} />}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium">
                                {u.name} {u.id === s.me.id && <span className="text-xs font-normal text-faint">({tr("you")})</span>}
                              </p>
                              <p className="truncate text-xs text-muted">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", ROLE_TONE[u.role])}>{tr(ROLE_NAME[u.role])}</span>
                          {limited && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-[11px] font-medium text-high" title={tr("Some abilities are switched off")}>
                              <Icon name="lock" size={11} /> {tr("Limited")}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1">
                            {u.clientId ? (
                              <Chip color={clientById(u.clientId)?.color}>{clientById(u.clientId)?.name}</Chip>
                            ) : u.teamIds.filter(teamById).length ? (
                              u.teamIds.filter(teamById).map((t) => (
                                <Chip key={t} color={teamById(t)?.color}>
                                  {teamById(t)?.name}
                                </Chip>
                              ))
                            ) : (
                              <span className="text-xs text-faint">{tr("No team")}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold">{u.role === "client" ? <span className="text-faint">–</span> : open}</td>
                        {admin && (
                          <td className="px-3 py-3 text-right">
                            <button onClick={() => setEditing(u.id)} className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink" aria-label={tr("Edit {name}", { name: u.name })}>
                              <Icon name="edit" size={15} />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Panel>

          {admin && pending.length > 0 && (
            <Panel title={tr("Waiting to sign in ({n})", { n: pending.length })}>
              <ul className="divide-y divide-line">
                {pending.map((i) => (
                  <li key={i.email} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{i.name || i.email}</span>
                      <span className="block truncate text-xs text-muted">
                        {i.email} · {tr(ROLE_NAME[i.role])} · {tr("invited {when}", { when: timeAgo(i.at) })}
                      </span>
                    </span>
                    <Button size="sm" variant="ghost" className="text-urgent" onClick={() => confirm(tr("Cancel the invite for {email}?", { email: i.email })) && s.cancelInvite(i.email)}>
                      {tr("Cancel invite")}
                    </Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title={tr("Teams ({n})", { n: s.teams.length })}>
            <ul className="divide-y divide-line">
              {s.teams.map((t) => (
                <TeamRow key={t.id} id={t.id} />
              ))}
            </ul>
            {admin && (
              <form
                className="flex gap-2 border-t border-line p-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (teamName.trim()) s.addTeam(teamName.trim().slice(0, 60), COLORS[s.teams.length % COLORS.length]);
                  setTeamName("");
                }}
              >
                <input value={teamName} maxLength={60} onChange={(e) => setTeamName(e.target.value)} placeholder={tr("New team name")} className={inputCls} />
                <Button variant="outline" type="submit">
                  {tr("Add")}
                </Button>
              </form>
            )}
          </Panel>

          <LabelsPanel />
        </div>
      </div>

      <Invite open={inviting} onClose={() => setInviting(false)} />
      {editing && <EditPerson id={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TeamRow({ id }: { id: string }) {
  const s = useStore();
  const t = s.teams.find((x) => x.id === id)!;
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState(t.name);
  const members = s.users.filter((u) => u.teamIds.includes(t.id));
  const admin = s.me.role === "admin";
  return (
    <li className="group px-5 py-3.5">
      {edit ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) s.updateTeam(t.id, { name: name.trim().slice(0, 60) });
            setEdit(false);
          }}
          className="space-y-2"
        >
          <input autoFocus value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className={inputCls} aria-label={tr("Team name")} />
          <div className="flex flex-wrap gap-1.5">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => s.updateTeam(t.id, { color: c })} className={cn("h-5 w-5 rounded-full", t.color === c && "ring-2 ring-ink ring-offset-1")} style={{ background: c }} aria-label={c} />
            ))}
          </div>
          <div className="flex gap-1.5">
            <Button size="sm" type="submit">
              {tr("Save")}
            </Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setEdit(false)}>
              {tr("Cancel")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              className="ml-auto text-urgent"
              onClick={() => confirm(tr("Delete the {name} team? People stay; they're just no longer in this team.", { name: t.name })) && s.deleteTeam(t.id)}
            >
              <Icon name="trash" size={14} />
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <Chip color={t.color}>{t.name}</Chip>
            <span className="ml-auto text-xs text-muted">{tr("{n} people", { n: members.length })}</span>
            {admin && (
              <button onClick={() => (setName(t.name), setEdit(true))} className="rounded p-1 text-faint opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100" aria-label={tr("Edit team")}>
                <Icon name="edit" size={14} />
              </button>
            )}
          </div>
          <div className="mt-2.5 flex -space-x-1.5">
            {members.map((m) => (
              <Avatar key={m.id} user={m} size={24} ring />
            ))}
          </div>
        </>
      )}
    </li>
  );
}

/** Labels: staff add, rename, recolour and delete them. */
function LabelsPanel() {
  const s = useStore();
  const [name, setName] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const staff = s.me.role === "admin" || s.me.role === "member";
  return (
    <Panel title={tr("Labels ({n})", { n: s.labels.length })}>
      <ul className="divide-y divide-line">
        {s.labels.map((l) => (
          <li key={l.id} className="group flex items-center gap-2 px-5 py-2.5 text-sm">
            {edit === l.id ? (
              <form
                className="flex flex-1 flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (draft.trim()) s.updateLabel(l.id, { name: draft.trim().slice(0, 40) });
                  setEdit(null);
                }}
              >
                <input autoFocus value={draft} maxLength={40} onChange={(e) => setDraft(e.target.value)} className={inputCls} aria-label={tr("Label name")} />
                <div className="flex flex-wrap items-center gap-1.5">
                  {COLORS.map((c) => (
                    <button key={c} type="button" onClick={() => s.updateLabel(l.id, { color: c })} className={cn("h-5 w-5 rounded-full", l.color === c && "ring-2 ring-ink ring-offset-1")} style={{ background: c }} aria-label={c} />
                  ))}
                  <button type="button" onClick={() => confirm(tr("Delete the label “{name}”? It's removed from every task.", { name: l.name })) && (s.deleteLabel(l.id), setEdit(null))} className="ml-auto rounded p-1 text-urgent" aria-label={tr("Delete label")}>
                    <Icon name="trash" size={14} />
                  </button>
                  <Button size="sm" type="submit">
                    {tr("Save")}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <span className="h-3 w-3 rounded" style={{ background: l.color }} />
                <span className="flex-1 truncate">{l.name}</span>
                <span className="text-xs text-faint">{s.cards.filter((c) => c.labels.includes(l.id)).length}</span>
                {staff && (
                  <button onClick={() => (setDraft(l.name), setEdit(l.id))} className="rounded p-1 text-faint opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100" aria-label={tr("Edit label")}>
                    <Icon name="edit" size={14} />
                  </button>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      {staff && (
        <form
          className="flex gap-2 border-t border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) s.addLabel(name, COLORS[s.labels.length % COLORS.length]);
            setName("");
          }}
        >
          <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={tr("New label")} className={inputCls} />
          <Button variant="outline" type="submit">
            {tr("Add")}
          </Button>
        </form>
      )}
    </Panel>
  );
}

/** Admin: everything about one person. */
function EditPerson({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useStore();
  const u = s.users.find((x) => x.id === id);
  const [f, setF] = useState<Pick<User, "name" | "title" | "role" | "teamIds" | "clientId" | "permissions">>(() => ({
    name: u?.name ?? "",
    title: u?.title ?? "",
    role: u?.role ?? "member",
    teamIds: u?.teamIds ?? [],
    clientId: u?.clientId,
    permissions: { ...(u?.permissions ?? {}) },
  }));
  if (!u) return null;
  const self = u.id === s.me.id;
  const perm = (k: keyof NonNullable<User["permissions"]>) => f.permissions?.[k] !== false;

  return (
    <Modal open onClose={onClose} label={tr("Edit {name}", { name: u.name })} width="max-w-2xl">
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          s.updateUser(u.id, {
            name: f.name.trim().slice(0, 120) || u.name,
            title: f.title.trim().slice(0, 120),
            role: self ? u.role : f.role,
            teamIds: f.role === "client" ? [] : f.teamIds,
            clientId: f.role === "client" ? f.clientId : undefined,
            permissions: f.permissions,
          });
          onClose();
        }}
      >
        <div className="flex items-center gap-3">
          <Avatar user={u} size={44} />
          <div className="min-w-0">
            <h2 className="truncate font-display text-2xl font-semibold">{u.name}</h2>
            <p className="truncate text-sm text-muted">{u.email}</p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input value={f.name} maxLength={120} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Job title">
            <input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} />
          </Field>
          <Field label="Role" hint={self ? "You can't change your own role." : undefined}>
            <select value={f.role} disabled={self} onChange={(e) => setF({ ...f, role: e.target.value as Role })} className={inputCls}>
              <option value="admin">{tr("Admin")}</option>
              <option value="member">{tr("Member")}</option>
              <option value="client">{tr("Client")}</option>
              <option value="viewer">{tr("No access")}</option>
            </select>
          </Field>
          {f.role === "client" && (
            <Field label="Client company">
              <select value={f.clientId ?? ""} onChange={(e) => setF({ ...f, clientId: e.target.value || undefined })} className={inputCls}>
                <option value="">–</option>
                {s.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {(f.role === "admin" || f.role === "member") && (
            <div className="sm:col-span-2">
              <Field label="Teams">
                <div className="flex flex-wrap gap-1.5">
                  {s.teams.map((t) => {
                    const on = f.teamIds.includes(t.id);
                    return (
                      <button
                        type="button"
                        key={t.id}
                        onClick={() => setF({ ...f, teamIds: on ? f.teamIds.filter((y) => y !== t.id) : [...f.teamIds, t.id] })}
                        className={cn("rounded-full border px-3 py-1 text-xs font-medium", on ? "border-brand bg-brand-soft text-brand-strong" : "border-line text-muted")}
                      >
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </Field>
            </div>
          )}
        </div>

        {f.role === "member" && (
          <div className="mt-6">
            <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold">
              <Icon name="shield" size={16} className="text-brand" /> {tr("What {name} can do", { name: f.name.split(" ")[0] || u.name })}
            </p>
            <p className="mb-3 text-xs text-muted">{tr("Switch off anything this member shouldn't do. The database enforces it, not just the screen.")}</p>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {PERMISSIONS.map((p) => (
                <li key={p.key}>
                  <label className="flex cursor-pointer items-start gap-3 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={perm(p.key)}
                      onChange={(e) => setF({ ...f, permissions: { ...f.permissions, [p.key]: e.target.checked } })}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-brand)]"
                    />
                    <span>
                      <span className="block text-sm font-medium">{tr(p.label)}</span>
                      <span className="block text-xs text-muted">{tr(p.hint)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        {f.role === "admin" && <p className="mt-5 rounded-lg bg-sunken px-3 py-2 text-xs text-ink-soft">{tr("Admins can do everything, including changing other people.")}</p>}
        {f.role === "viewer" && <p className="mt-5 rounded-lg bg-urgent-soft px-3 py-2 text-xs text-urgent">{tr("No access: they can still sign in, but see nothing. Their past work stays.")}</p>}

        <div className="mt-7 flex flex-wrap items-center justify-end gap-2">
          {!self && u.role !== "viewer" && (
            <Button
              type="button"
              variant="ghost"
              className="mr-auto text-urgent"
              onClick={() => {
                if (!confirm(tr("Remove {name}'s access? They keep their account but see nothing. You can give access back any time.", { name: u.name }))) return;
                s.updateUser(u.id, { role: "viewer" });
                onClose();
              }}
            >
              <Icon name="lock" size={15} /> {tr("Remove access")}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button type="submit">{tr("Save changes")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Invite({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [teams, setTeams] = useState<string[]>([]);
  return (
    <Modal open={open} onClose={onClose} label={tr("Invite person")} width="max-w-lg">
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name || !email) return;
          s.inviteUser({ name: name.slice(0, 120), email: email.trim(), title: title.slice(0, 120) || "Team member", role, teamIds: teams, color: COLORS[s.users.length % COLORS.length] });
          setName("");
          setEmail("");
          setTitle("");
          setTeams([]);
          onClose();
        }}
      >
        <h2 className="font-display text-2xl font-semibold">{tr("Invite a person")}</h2>
        <p className="mt-1 text-sm text-muted">{tr("They sign in at the login page with this email and get this role straight away.")}</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <input autoFocus value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Work email">
            <input type="email" value={email} maxLength={320} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Job title">
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Role">
            <select value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputCls}>
              <option value="member">{tr("Member")}</option>
              <option value="admin">{tr("Admin")}</option>
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Teams">
              <div className="flex flex-wrap gap-1.5">
                {s.teams.map((t) => {
                  const on = teams.includes(t.id);
                  return (
                    <button type="button" key={t.id} onClick={() => setTeams((x) => (on ? x.filter((y) => y !== t.id) : [...x, t.id]))} className={cn("rounded-full border px-3 py-1 text-xs font-medium", on ? "border-brand bg-brand-soft text-brand-strong" : "border-line text-muted")}>
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </Field>
          </div>
        </div>
        <div className="mt-7 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button type="submit" disabled={!name || !email}>
            {tr("Send invite")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
