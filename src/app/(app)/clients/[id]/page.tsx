"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { cn, dueState, shortDate, timeAgo } from "@/lib/format";
import { Avatar, Button, Empty, Field, Icon, inputCls, Panel, PriorityPill, Progress } from "@/components/ui";
import { useNewProject } from "@/components/NewProject";
import { ClientEdit } from "@/components/ClientEdit";
import { loc, tr } from "@/lib/i18n";

export default function ClientDetail() {
  const { id } = useParams<{ id: string }>();
  const s = useStore();
  const { clientById, isDone, boardById, userById } = useHelpers();
  const c = clientById(id);
  const [inviting, setInviting] = useState(false);
  const [email, setEmail] = useState("");
  const [nm, setNm] = useState("");
  const newProject = useNewProject();
  const [editing, setEditing] = useState(false);

  if (!c) return <Empty title={tr("Client not found")} />;
  const boards = s.boards.filter((b) => b.clientId === c.id);
  const cards = s.cards.filter((k) => !k.archived && boardById(k.boardId)?.clientId === c.id);
  const approvals = cards.filter((k) => s.lists.find((l) => l.id === k.listId)?.kind === "approval");
  const requests = s.requests.filter((r) => r.clientId === c.id);
  const contacts = s.users.filter((u) => u.clientId === c.id);
  const activity = s.activity.filter((a) => boardById(a.boardId)?.clientId === c.id).slice(0, 8);

  return (
    <div className="mx-auto max-w-6xl">
      <Link href="/clients" className="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-ink">
        <Icon name="back" size={14} /> {tr("All clients")}
      </Link>
      <div className="mb-8 flex flex-wrap items-center gap-4">
        {c.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.image} alt="" className="h-14 w-14 rounded-2xl object-cover" />
        ) : (
          <span className="grid h-14 w-14 place-items-center rounded-2xl font-display text-2xl font-semibold text-white" style={{ background: c.color }}>
            {c.name[0]}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-3xl font-semibold">{c.name}</h1>
          <p className="text-sm text-muted">
            {c.industry} · <span className="capitalize">{tr(c.status === "paused" ? "Paused" : c.status === "completed" ? "Completed" : "Active")}</span>
          </p>
        </div>
        {s.me.role === "admin" && (
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Icon name="edit" size={16} /> {tr("Edit")}
          </Button>
        )}
        <Link href={`/clients/${c.id}/report`}>
          <Button variant="outline">
            <Icon name="chart" size={16} /> {tr("Weekly report")}
          </Button>
        </Link>
        <Button variant="outline" onClick={() => setInviting(true)}>
          <Icon name="plus" size={16} /> {tr("Invite to portal")}
        </Button>
        <Button onClick={() => newProject({ clientId: c.id })}>
          <Icon name="plus" size={16} /> {tr("New project")}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Panel
            title={tr("Projects ({n})", { n: boards.length })}
            action={
              <button onClick={() => newProject({ clientId: c.id })} className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
                <Icon name="plus" size={14} /> {tr("Add project")}
              </button>
            }
          >
            <ul className="divide-y divide-line">
              {boards.map((b) => {
                const bc = cards.filter((k) => k.boardId === b.id);
                const d = bc.filter(isDone).length;
                const od = bc.filter((k) => !isDone(k) && dueState(k.due) === "overdue").length;
                return (
                  <li key={b.id}>
                    <Link href={`/boards/${b.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-canvas/50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {b.cover ? <img src={b.cover} alt="" className="h-10 w-14 rounded-lg object-cover" /> : <span className="h-8 w-1.5 rounded-full" style={{ background: b.color }} />}
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{b.name}</span>
                        <span className="text-xs text-muted">
                          {tr("{done}/{total} done", { done: d, total: bc.length })}{od > 0 && <span className="font-semibold text-urgent"> · {tr("{n} overdue", { n: od })}</span>}
                        </span>
                      </span>
                      <Progress value={bc.length ? d / bc.length : 0} className="w-28" />
                    </Link>
                  </li>
                );
              })}
              {boards.length === 0 && (
                <li className="px-5 py-8 text-center">
                  <p className="text-sm text-muted">{tr("No projects for {name} yet.", { name: c.name })}</p>
                  <Button size="sm" className="mt-3" onClick={() => newProject({ clientId: c.id })}>
                    <Icon name="plus" size={14} /> {tr("Create the first project")}
                  </Button>
                </li>
              )}
            </ul>
          </Panel>

          <Panel title={tr("Waiting for client approval ({n})", { n: approvals.length })}>
            <ul className="divide-y divide-line">
              {approvals.map((k) => (
                <li key={k.id}>
                  <Link href={`/boards/${k.boardId}?card=${k.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas/50">
                    <span className="flex-1 text-sm font-medium">{k.title}</span>
                    <span className="text-xs text-muted">{tr("sent {when}", { when: timeAgo(k.history[0]?.at ?? k.createdAt) })}</span>
                  </Link>
                </li>
              ))}
              {approvals.length === 0 && <li className="px-5 py-6 text-sm text-muted">{tr("Nothing waiting on the client.")}</li>}
            </ul>
          </Panel>

          <Panel title={tr("Requests ({n})", { n: requests.length })}>
            <ul className="divide-y divide-line">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{r.title}</span>
                    <span className="text-xs text-muted">
                      {userById(r.by)?.name} · {timeAgo(r.at)}
                      {r.wantedBy && ` · ${tr("wanted by {date}", { date: shortDate(r.wantedBy) })}`}
                    </span>
                  </span>
                  <PriorityPill p={r.priority} compact />
                  <select
                    value={r.status}
                    onChange={(e) => s.setRequestStatus(r.id, e.target.value as typeof r.status)}
                    aria-label={tr("Request status")}
                    className={cn("h-7 rounded-full border-0 px-2 text-[11px] font-semibold", r.status === "new" ? "bg-high-soft text-high" : r.status === "accepted" ? "bg-ok-soft text-ok" : "bg-sunken text-muted")}
                  >
                    <option value="new">{tr("New")}</option>
                    <option value="accepted">{tr("Accepted")}</option>
                    <option value="declined">{tr("Declined")}</option>
                  </select>
                  <button onClick={() => confirm(tr("Delete this request? The task it created stays.")) && s.deleteRequest(r.id)} className="rounded p-1 text-faint hover:text-urgent" aria-label={tr("Delete request")}>
                    <Icon name="trash" size={14} />
                  </button>
                </li>
              ))}
              {requests.length === 0 && <li className="px-5 py-6 text-sm text-muted">{tr("No requests from this client yet.")}</li>}
            </ul>
          </Panel>
        </div>

        <div className="space-y-6">
          {s.me.role === "admin" && <ClientBudgetPanel clientId={c.id} />}
          <Panel title={tr("Contact")}>
            <dl className="space-y-3 px-5 py-4 text-sm">
              {[
                ["Contact person", c.contact],
                ["Email", c.email],
                ["Phone", c.phone],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted">{tr(k)}</dt>
                  <dd className="truncate text-right font-medium">{v || "–"}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel title={tr("Portal logins")}>
            <ul className="space-y-3 px-5 py-4">
              {contacts.map((u) => (
                <li key={u.id} className="flex items-center gap-3">
                  <Avatar user={u} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{u.name}</span>
                    <span className="block truncate text-xs text-muted">{u.email}</span>
                  </span>
                  <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[11px] font-semibold text-ok">{tr("Active")}</span>
                </li>
              ))}
              {contacts.length === 0 && <li className="text-sm text-muted">{tr("Nobody from {name} can log in yet.", { name: c.name })}</li>}
            </ul>
            {inviting && (
              <form
                className="space-y-3 border-t border-line px-5 py-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!email || !nm) return;
                  s.inviteUser({ name: nm, email, role: "client", title: `Contact, ${c.name}`, teamIds: [], clientId: c.id, color: c.color });
                  setEmail("");
                  setNm("");
                  setInviting(false);
                }}
              >
                <Field label={tr("Name")}>
                  <input value={nm} onChange={(e) => setNm(e.target.value)} className={inputCls} />
                </Field>
                <Field label={tr("Email")} hint={tr("They get an email link to set a password. They will only see this client's projects.")}>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
                </Field>
                <div className="flex gap-2">
                  <Button size="sm" type="submit">
                    {tr("Send invite")}
                  </Button>
                  <Button size="sm" variant="ghost" type="button" onClick={() => setInviting(false)}>
                    {tr("Cancel")}
                  </Button>
                </div>
              </form>
            )}
          </Panel>

          <Panel title={tr("Recent activity")}>
            <ul className="space-y-3.5 px-5 py-4">
              {activity.map((a) => (
                <li key={a.id} className="flex gap-3 text-sm">
                  <Avatar user={userById(a.userId)} size={24} />
                  <p className="leading-snug text-ink-soft">
                    <span className="font-semibold text-ink">{userById(a.userId)?.name.split(" ")[0]}</span> {a.text}
                    <span className="block text-xs text-faint">{timeAgo(a.at)}</span>
                  </p>
                </li>
              ))}
              {activity.length === 0 && <li className="text-sm text-muted">{tr("No activity yet.")}</li>}
            </ul>
          </Panel>
        </div>
      </div>
      {editing && <ClientEdit client={c} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Internal hours budget and rate for a client, against time logged on all their projects. */
function ClientBudgetPanel({ clientId }: { clientId: string }) {
  const s = useStore();
  const b = s.clientBudgets.find((x) => x.id === clientId);
  const [editing, setEditing] = useState(false);
  const [hours, setHours] = useState(b?.budgetHours?.toString() ?? "");
  const [rate, setRate] = useState(b?.hourlyRate?.toString() ?? "");
  const boards = new Set(s.boards.filter((x) => x.clientId === clientId).map((x) => x.id));
  const monthStart = new Date().toLocaleDateString("en-CA").slice(0, 8) + "01";
  const all = s.timeEntries.filter((e) => boards.has(e.boardId));
  const usedH = all.reduce((n, e) => n + e.minutes, 0) / 60;
  const monthH = all.filter((e) => e.spentOn >= monthStart).reduce((n, e) => n + e.minutes, 0) / 60;
  const money = (h: number) => (b?.hourlyRate ? `₹${Math.round(h * b.hourlyRate).toLocaleString(loc())}` : "");
  const pct = b?.budgetHours ? usedH / b.budgetHours : 0;

  return (
    <Panel title={tr("Budget (team only)")} action={<button onClick={() => setEditing((v) => !v)} className="text-xs font-semibold text-brand hover:underline">{editing ? tr("Close") : tr("Edit")}</button>}>
      <div className="space-y-3 p-5 text-sm">
        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const h = hours.trim() === "" ? undefined : Math.max(0, Number(hours));
              const r = rate.trim() === "" ? undefined : Math.max(0, Number(rate));
              if ((h !== undefined && Number.isNaN(h)) || (r !== undefined && Number.isNaN(r))) return;
              s.setClientBudget(clientId, { budgetHours: h, hourlyRate: r });
              setEditing(false);
            }}
          >
            <Field label={tr("Budgeted hours (total)")}>
              <input type="number" min={0} step="0.5" value={hours} onChange={(e) => setHours(e.target.value)} className={inputCls} />
            </Field>
            <Field label={tr("Hourly rate (₹)")}>
              <input type="number" min={0} step="50" value={rate} onChange={(e) => setRate(e.target.value)} className={inputCls} />
            </Field>
            <Button type="submit" size="sm">
              {tr("Save")}
            </Button>
          </form>
        ) : (
          <>
            <div className="flex justify-between">
              <span className="text-muted">{tr("Logged, all time")}</span>
              <span className="font-semibold">
                {b?.budgetHours ? tr("{used} h of {budget} h", { used: usedH.toFixed(1), budget: b.budgetHours }) : tr("{n} h", { n: usedH.toFixed(1) })} {money(usedH) && <span className="font-normal text-muted">· {money(usedH)}</span>}
              </span>
            </div>
            {b?.budgetHours ? <Progress value={Math.min(1, pct)} /> : null}
            {pct > 1 && <p className="text-xs font-semibold text-urgent">{tr("Over budget by {n} h", { n: (usedH - (b?.budgetHours ?? 0)).toFixed(1) })}</p>}
            {pct > 0.8 && pct <= 1 && <p className="text-xs font-semibold text-high">{tr("{pct}% of the budget used", { pct: Math.round(pct * 100) })}</p>}
            <div className="flex justify-between">
              <span className="text-muted">{tr("This month")}</span>
              <span className="font-semibold">
                {tr("{n} h", { n: monthH.toFixed(1) })} {money(monthH) && <span className="font-normal text-muted">· {money(monthH)}</span>}
              </span>
            </div>
            {!b?.budgetHours && !b?.hourlyRate && <p className="text-xs text-faint">{tr("Set a budget and rate to track cost. Clients never see this.")}</p>}
          </>
        )}
      </div>
    </Panel>
  );
}
