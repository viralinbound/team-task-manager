"use client";

import { useEffect, useState } from "react";
import { nextDue, useHelpers, useStore } from "@/lib/store";
import { Attachments } from "./Attachments";
import { CustomFields, TimeTracker } from "./TaskExtras";
import type { Card, Priority } from "@/lib/types";
import { cn, PRIORITY, timeAgo } from "@/lib/format";
import { Avatar, Button, DueChip, Icon, inputCls, Modal, PriorityPill, Progress } from "./ui";
import { loc, tr } from "@/lib/i18n";

export function CardModal({ cardId, onClose, client }: { cardId: string | null; onClose: () => void; client?: boolean }) {
  const s = useStore();
  const { userById, teamById, listById, labelById, boardById, isDone } = useHelpers();
  const card = s.cards.find((c) => c.id === cardId);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [comment, setComment] = useState("");
  const [internal, setInternal] = useState(false);
  const [newCheck, setNewCheck] = useState("");
  const [changeText, setChangeText] = useState("");
  const [askChanges, setAskChanges] = useState(false);
  const [tab, setTab] = useState<"comments" | "history">("comments");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  // tell teammates which task I have open
  const { setPresence } = s;
  useEffect(() => {
    if (!cardId) return;
    setPresence({ path: window.location.pathname, cardId });
    return () => setPresence({ path: window.location.pathname });
  }, [cardId, setPresence]);

  useEffect(() => {
    if (card) {
      setTitle(card.title);
      setDesc(card.description);
      setAskChanges(false);
      setChangeText("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardId]);

  if (!card) return <Modal open={false} onClose={onClose} label={tr("Card")}>{null}</Modal>;

  const board = boardById(card.boardId);
  const list = listById(card.listId);
  const lists = s.lists.filter((l) => l.boardId === card.boardId);
  const members = s.users.filter((u) => board?.memberIds.includes(u.id));
  const team = teamById(card.teamId);
  const done = isDone(card);
  const canEdit = !client && s.canEditCard(card);
  const alsoHere = Object.entries(s.online)
    .filter(([id, p]) => id !== s.me.id && p.cardId === card.id)
    .map(([id]) => userById(id))
    .filter(Boolean);
  const isTeamMember = team && s.me.teamIds.includes(team.id);
  const checked = card.checklist.filter((c) => c.done).length;
  const comments = client ? card.comments.filter((c) => !c.internal) : card.comments;

  return (
    <Modal open onClose={onClose} label={card.title} width="max-w-4xl">
      {card.cover && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card.cover} alt="" className="block h-44 w-full rounded-t-2xl object-cover sm:h-56" />
      )}
      {/* header */}
      <div className="flex items-start gap-3 border-b border-line px-5 pt-5 pb-4 sm:px-7">
        <div className="min-w-0 flex-1">
          <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
            <span className="h-2 w-2 rounded-[3px]" style={{ background: board?.color }} />
            {board?.name}
            <Icon name="arrow" size={12} className="text-faint" />
            <span className="font-semibold text-ink-soft">{list?.name}</span>
            {!card.clientVisible && !client && (
              <span className="ml-1 inline-flex items-center gap-1 rounded bg-sunken px-1.5 py-0.5 font-medium text-ink-soft">
                <Icon name="lock" size={12} /> {tr("Internal only")}
              </span>
            )}
          </p>
          {alsoHere.length > 0 && (
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ok">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ok" />
              {tr("{names} also has this open", { names: alsoHere.map((u) => u!.name.split(" ")[0]).join(", ") })}
            </p>
          )}
          {!client && !canEdit && s.me.role === "member" && (
            <p className="mb-1.5 inline-flex items-center gap-1 rounded bg-sunken px-1.5 py-0.5 text-[11px] font-medium text-ink-soft">
              <Icon name="lock" size={12} /> {tr("View only: this task isn't assigned to you")}
            </p>
          )}
          {canEdit ? (
            <input
              value={title}
              maxLength={500}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title.trim() && title !== card.title && s.updateCard(card.id, { title: title.trim() }, "renamed this card")}
              className="w-full rounded-md bg-transparent font-display text-2xl leading-tight font-semibold text-ink outline-none focus:bg-canvas"
            />
          ) : (
            <h2 className="font-display text-2xl leading-tight font-semibold">{card.title}</h2>
          )}
        </div>
        <button onClick={onClose} className="focus-ring rounded-lg p-2 text-muted hover:bg-sunken" aria-label={tr("Close")}>
          <Icon name="x" />
        </button>
      </div>

      {/* client approval banner */}
      {client && list?.kind === "approval" && (
        <div className="mx-5 mt-5 rounded-xl border border-brand/30 bg-brand-soft p-4 sm:mx-7">
          <p className="text-sm font-semibold text-brand-strong">{tr("This is ready for your approval")}</p>
          <p className="mt-0.5 text-sm text-ink-soft">{tr("Approve it, or tell the team what to change.")}</p>
          {!askChanges ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  s.approve(card.id);
                  onClose();
                }}
              >
                <Icon name="check" size={16} /> {tr("Approve")}
              </Button>
              <Button variant="outline" onClick={() => setAskChanges(true)}>
                {tr("Request changes")}
              </Button>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              <textarea autoFocus value={changeText} onChange={(e) => setChangeText(e.target.value)} rows={3} placeholder={tr("What should the team change?")} className={inputCls} />
              <div className="flex gap-2">
                <Button
                  disabled={!changeText.trim()}
                  onClick={() => {
                    s.requestChanges(card.id, changeText.trim());
                    onClose();
                  }}
                >
                  {tr("Send to team")}
                </Button>
                <Button variant="ghost" onClick={() => setAskChanges(false)}>
                  {tr("Cancel")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-8 px-5 py-6 sm:px-7 md:grid-cols-[1fr_250px]">
        {/* main column */}
        <div className="min-w-0 space-y-7">
          <section>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-faint uppercase">{tr("Description")}</h3>
            {canEdit ? (
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                onBlur={() => desc !== card.description && s.updateCard(card.id, { description: desc }, "updated the description")}
                rows={desc ? 4 : 2}
                placeholder={tr("Add details, links, what “done” looks like…")}
                className={cn(inputCls, "resize-y leading-relaxed")}
              />
            ) : (
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-soft">{card.description || tr("No description.")}</p>
            )}
          </section>

          {(card.checklist.length > 0 || canEdit) && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold tracking-wide text-faint uppercase">{tr("Subtasks")}</h3>
                {card.checklist.length > 0 && (
                  <span className="text-xs font-medium text-muted">
                    {tr("{done} of {total}", { done: checked, total: card.checklist.length })}
                  </span>
                )}
              </div>
              {card.checklist.length > 0 && <Progress value={checked / card.checklist.length} className="mb-3" />}
              <ul className="space-y-1">
                {card.checklist.map((i) => {
                  const owner = userById(i.assigneeId);
                  return (
                    <li key={i.id} className={cn("group flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2 py-1.5", canEdit && "hover:bg-canvas")}>
                      <input type="checkbox" checked={i.done} disabled={!canEdit} onChange={() => s.toggleCheck(card.id, i.id)} className="h-4 w-4 shrink-0 accent-[var(--color-brand)]" aria-label={tr("Done: {task}", { task: i.text })} />
                      <span className={cn("min-w-[9rem] flex-1 basis-[9rem] text-sm", i.done ? "text-faint line-through" : "text-ink")}>{i.text}</span>
                      {canEdit ? (
                        <>
                          <select
                            value={i.assigneeId ?? ""}
                            onChange={(e) => s.updateCheck(card.id, i.id, { assigneeId: e.target.value || undefined })}
                            className={cn("h-7 max-w-[7.5rem] rounded-md border border-line bg-surface px-1 text-[11px]", !i.assigneeId && "text-faint")}
                            aria-label={tr("Subtask owner")}
                          >
                            <option value="">{tr("No owner")}</option>
                            {members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name.split(" ")[0]}
                              </option>
                            ))}
                          </select>
                          <input
                            type="date"
                            value={i.due ?? ""}
                            onChange={(e) => s.updateCheck(card.id, i.id, { due: e.target.value || undefined })}
                            className={cn("h-7 w-[7.6rem] rounded-md border border-line bg-surface px-1 text-[11px]", !i.due && "text-faint")}
                            aria-label={tr("Subtask due date")}
                          />
                          <button onClick={() => s.removeCheck(card.id, i.id)} className="rounded p-0.5 text-faint opacity-0 group-hover:opacity-100 hover:text-urgent focus:opacity-100" aria-label={tr("Remove {name}", { name: i.text })}>
                            <Icon name="x" size={14} />
                          </button>
                        </>
                      ) : (
                        <>
                          {owner && <Avatar user={owner} size={20} />}
                          {i.due && <DueChip due={i.due} done={i.done} compact />}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
              {canEdit && (
                <form
                  className="mt-2 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newCheck.trim()) s.addCheck(card.id, newCheck.trim());
                    setNewCheck("");
                  }}
                >
                  <input value={newCheck} onChange={(e) => setNewCheck(e.target.value)} placeholder={tr("Add a subtask")} className={inputCls} />
                  <Button variant="outline" type="submit">
                    {tr("Add")}
                  </Button>
                </form>
              )}
            </section>
          )}

          <CustomFields card={card} canEdit={canEdit} />

          <Attachments card={card} canEdit={canEdit} />

          {!client && s.can("track_time") && <TimeTracker card={card} />}

          <section>
            <div className="mb-3 flex gap-1 border-b border-line">
              {(["comments", "history"] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={cn("-mb-px border-b-2 px-3 pb-2 text-sm font-semibold capitalize", tab === t ? "border-brand text-ink" : "border-transparent text-muted hover:text-ink")}
                >
                  {t === "comments" ? tr("Comments ({n})", { n: comments.length }) : tr("History")}
                </button>
              ))}
            </div>

            {tab === "comments" ? (
              <>
                <ul className="space-y-4">
                  {comments.map((c) => {
                    const u = userById(c.userId);
                    const mine = c.userId === s.me.id;
                    const isEditing = editing?.id === c.id;
                    return (
                      <li key={c.id} className="group flex gap-3">
                        <Avatar user={u} size={30} />
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-1 text-xs text-muted">
                            <span className="font-semibold text-ink">{u?.name}</span> · {timeAgo(c.at)}
                            {c.editedAt && <span className="text-faint">· {tr("edited")}</span>}
                            {c.internal && <span className="ml-1 rounded bg-high-soft px-1.5 py-0.5 font-semibold text-high">{tr("Internal")}</span>}
                            {(mine || s.me.role === "admin") && !isEditing && (
                              <span className="ml-auto flex gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                                {mine && (
                                  <button onClick={() => setEditing({ id: c.id, text: c.text })} className="rounded p-1 text-faint hover:bg-sunken hover:text-ink" aria-label={tr("Edit comment")}>
                                    <Icon name="edit" size={13} />
                                  </button>
                                )}
                                <button onClick={() => confirm(tr("Delete this comment?")) && s.deleteComment(card.id, c.id)} className="rounded p-1 text-faint hover:bg-sunken hover:text-urgent" aria-label={tr("Delete comment")}>
                                  <Icon name="trash" size={13} />
                                </button>
                              </span>
                            )}
                          </p>
                          {isEditing ? (
                            <form
                              className="mt-1"
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (editing.text.trim()) s.editComment(card.id, c.id, editing.text.trim());
                                setEditing(null);
                              }}
                            >
                              <textarea autoFocus value={editing.text} maxLength={10000} onChange={(e) => setEditing({ id: c.id, text: e.target.value })} rows={2} className={inputCls} />
                              <div className="mt-1.5 flex gap-1.5">
                                <Button size="sm" type="submit" disabled={!editing.text.trim()}>
                                  {tr("Save")}
                                </Button>
                                <Button size="sm" variant="ghost" type="button" onClick={() => setEditing(null)}>
                                  {tr("Cancel")}
                                </Button>
                              </div>
                            </form>
                          ) : (
                            <p className={cn("mt-1 rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap", c.internal ? "bg-high-soft/60" : "bg-canvas")}>{c.text}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                  {comments.length === 0 && <li className="text-sm text-muted">{tr("No comments yet.")}</li>}
                </ul>
                {s.me.role !== "viewer" && (
                  <form
                    className="mt-4 flex gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!comment.trim()) return;
                      s.addComment(card.id, comment.trim(), client ? false : internal);
                      setComment("");
                    }}
                  >
                    <Avatar user={s.me} size={30} />
                    <div className="flex-1">
                      <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={10000} placeholder={client ? tr("Write a message to the team…") : tr("Write a comment… use @Name to mention")} className={inputCls} />
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <Button size="sm" type="submit" disabled={!comment.trim()}>
                          {tr("Comment")}
                        </Button>
                        {!client && (
                          <label className="flex items-center gap-2 text-xs font-medium text-ink-soft">
                            <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-[var(--color-high)]" />
                            {tr("Internal (hidden from client)")}
                          </label>
                        )}
                      </div>
                    </div>
                  </form>
                )}
              </>
            ) : (
              <ul className="space-y-3">
                {card.history.map((h, i) => {
                  const u = userById(h.userId);
                  return (
                    <li key={i} className="flex items-center gap-3 text-sm">
                      <Avatar user={u} size={24} />
                      <span className="text-ink-soft">
                        <span className="font-semibold text-ink">{u?.name.split(" ")[0]}</span> {h.text}
                      </span>
                      <span className="ml-auto shrink-0 text-xs text-faint">{timeAgo(h.at)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* side column */}
        <aside className="space-y-5 text-sm">
          {canEdit && (
            <Side label={tr("Status")}>
              <select
                value={card.listId}
                onChange={(e) => {
                  const ids = s.cards.filter((c) => c.listId === e.target.value).sort((a, b) => a.order - b.order).map((c) => c.id);
                  const cols: Record<string, string[]> = {};
                  lists.forEach((l) => (cols[l.id] = s.cards.filter((c) => c.listId === l.id && c.id !== card.id).sort((a, b) => a.order - b.order).map((c) => c.id)));
                  cols[e.target.value] = [...ids.filter((x) => x !== card.id), card.id];
                  s.reorderBoard(card.boardId, cols, card.id);
                }}
                className={inputCls}
              >
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </Side>
          )}

          <Side label={tr("Assigned to")}>
            <div className="space-y-1.5">
              {card.assigneeIds.map((id) => {
                const u = userById(id);
                return (
                  <div key={id} className="flex items-center gap-2">
                    <Avatar user={u} size={24} />
                    <span className="flex-1 truncate">{u?.name}</span>
                    {canEdit && (
                      <button onClick={() => s.setAssignees(card.id, card.assigneeIds.filter((x) => x !== id))} className="rounded p-0.5 text-faint hover:text-urgent" aria-label={tr("Remove {name}", { name: u?.name ?? "" })}>
                        <Icon name="x" size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
              {card.assigneeIds.length === 0 && <p className="text-muted">{tr("Nobody yet")}</p>}
              {canEdit && (
                <select value="" onChange={(e) => e.target.value && s.setAssignees(card.id, [...card.assigneeIds, e.target.value])} className={cn(inputCls, "mt-1")}>
                  <option value="">{tr("+ Assign a person")}</option>
                  {members
                    .filter((u) => !card.assigneeIds.includes(u.id) && u.role !== "client")
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} – {u.title}
                      </option>
                    ))}
                </select>
              )}
              {canEdit && card.assigneeIds.length === 0 && <SmartAssign cardId={card.id} />}
              {!client && card.assignedBy && <p className="pt-1 text-xs text-faint">{tr("Assigned by {name}", { name: userById(card.assignedBy)?.name ?? "" })}</p>}
            </div>
          </Side>

          {!client && (
            <Side label={tr("Team")}>
              {canEdit ? (
                <select value={card.teamId ?? ""} onChange={(e) => s.setTeam(card.id, e.target.value || undefined)} className={inputCls}>
                  <option value="">{tr("No team")}</option>
                  {s.teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              ) : (
                <p>{team?.name ?? "–"}</p>
              )}
              {team && (
                <div className="mt-2">
                  {card.claimedBy ? (
                    <p className="text-xs text-muted">
                      {tr("Claimed by")} <span className="font-semibold text-ink">{userById(card.claimedBy)?.name}</span>
                    </p>
                  ) : isTeamMember ? (
                    <Button size="sm" className="w-full" onClick={() => s.claim(card.id)}>
                      {tr("Claim this task")}
                    </Button>
                  ) : (
                    <p className="text-xs font-medium text-high">{tr("Waiting for a {team} member to claim", { team: team.name })}</p>
                  )}
                </div>
              )}
            </Side>
          )}

          {canEdit && (
            <Side label={tr("Start date")}>
              <input type="date" value={card.start ?? ""} max={card.due} onChange={(e) => s.updateCard(card.id, { start: e.target.value || undefined }, "changed the start date")} className={inputCls} />
            </Side>
          )}

          <Side label={tr("Due date")}>
            {canEdit ? (
              <input type="date" value={card.due ?? ""} onChange={(e) => s.updateCard(card.id, { due: e.target.value || undefined }, "changed the due date")} className={inputCls} />
            ) : (
              <DueChip due={card.due} done={done} />
            )}
          </Side>

          {canEdit ? (
            <Side label={tr("Repeat")}>
              <select
                value={card.repeat ?? ""}
                onChange={(e) => s.updateCard(card.id, { repeat: (e.target.value || undefined) as Card["repeat"] }, e.target.value ? `set this to repeat ${e.target.value}` : "stopped repeating this")}
                className={inputCls}
              >
                <option value="">{tr("Does not repeat")}</option>
                <option value="daily">{tr("Every day")}</option>
                <option value="weekly">{tr("Every week")}</option>
                <option value="monthly">{tr("Every month")}</option>
              </select>
              {card.repeat && (
                <p className="mt-1.5 text-[11px] text-muted">
                  {card.due
                    ? tr("When this is done, the next one is created automatically (due {date}).", { date: new Date(nextDue(card.due, card.repeat) + "T00:00:00").toLocaleDateString(loc(), { day: "numeric", month: "short" }) })
                    : tr("When this is done, the next one is created automatically.")}
                </p>
              )}
            </Side>
          ) : (
            card.repeat && (
              <Side label={tr("Repeat")}>
                <p className="text-sm">{tr(card.repeat === "daily" ? "Every day" : card.repeat === "weekly" ? "Every week" : "Every month")}</p>
              </Side>
            )
          )}

          <Side label={tr("Priority")}>
            {canEdit ? (
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => s.updateCard(card.id, { priority: p }, `set priority to ${PRIORITY[p].label}`)}
                    className={cn("rounded-lg border px-2 py-1.5 text-xs font-semibold", card.priority === p ? `${PRIORITY[p].bg} ${PRIORITY[p].text} border-transparent` : "border-line text-muted hover:border-line-strong")}
                  >
                    {tr(PRIORITY[p].label)}
                  </button>
                ))}
              </div>
            ) : (
              <PriorityPill p={card.priority} />
            )}
          </Side>

          {!client && (
            <Side label={tr("Labels")}>
              <div className="flex flex-wrap gap-1.5">
                {s.labels.map((l) => {
                  const on = card.labels.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      disabled={!canEdit}
                      onClick={() => s.updateCard(card.id, { labels: on ? card.labels.filter((x) => x !== l.id) : [...card.labels, l.id] })}
                      className={cn("rounded-md border px-2 py-1 text-xs font-medium", on ? "border-transparent text-white" : "border-line text-muted hover:border-line-strong")}
                      style={on ? { background: labelById(l.id)?.color } : undefined}
                    >
                      {l.name}
                    </button>
                  );
                })}
              </div>
            </Side>
          )}

          {canEdit && board?.clientId && (
            <Side label={tr("Client can see")}>
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-sm">{card.clientVisible ? tr("Visible in portal") : tr("Internal only")}</span>
                <input type="checkbox" checked={card.clientVisible} onChange={(e) => s.updateCard(card.id, { clientVisible: e.target.checked }, e.target.checked ? "made this visible to the client" : "hid this from the client")} className="h-4 w-4 accent-[var(--color-brand)]" />
              </label>
            </Side>
          )}

          {canEdit && (
            <div className="space-y-0.5 border-t border-line pt-4">
              {s.can("create_tasks") && (
                <Button variant="ghost" size="sm" className="w-full justify-start text-muted" onClick={() => s.duplicateCard(card.id)}>
                  <Icon name="copy" size={16} /> {tr("Make a copy")}
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-muted"
                onClick={() => {
                  s.archiveCard(card.id, !card.archived);
                  onClose();
                }}
              >
                <Icon name="archive" size={16} /> {card.archived ? tr("Restore card") : tr("Archive card")}
              </Button>
              {s.can("delete_tasks") && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-urgent hover:bg-urgent-soft"
                  onClick={() => {
                    if (!confirm(tr("Delete “{title}” for good? Its comments and time entries go too. This can't be undone.", { title: card.title }))) return;
                    s.deleteCard(card.id);
                    onClose();
                  }}
                >
                  <Icon name="trash" size={16} /> {tr("Delete task")}
                </Button>
              )}
            </div>
          )}
        </aside>
      </div>
    </Modal>
  );
}

function Side({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold tracking-wide text-faint uppercase">{tr(label)}</p>
      {children}
    </div>
  );
}

/**
 * Smart assign: suggests who should take an unassigned task, without AI.
 * Prefers people on the task's team and people whose job title matches the task's labels,
 * then whoever has the fewest open (and overdue) tasks right now.
 */
function SmartAssign({ cardId }: { cardId: string }) {
  const s = useStore();
  const { isDone, boardById, teamById, labelById } = useHelpers();
  const card = s.cards.find((c) => c.id === cardId);
  if (!card) return null;
  const board = boardById(card.boardId);
  const today = new Date().toLocaleDateString("en-CA");
  const labelWords = card.labels.map((l) => labelById(l)?.name.toLowerCase() ?? "");
  const KEYWORDS: Record<string, string[]> = {
    website: ["developer", "frontend", "full-stack", "designer"],
    social: ["content", "writer", "marketer", "designer"],
    ads: ["marketer", "performance"],
    seo: ["content", "writer", "marketer"],
    branding: ["designer"],
    bug: ["developer", "frontend", "full-stack"],
  };
  const candidates = s.users
    .filter((u) => (u.role === "admin" || u.role === "member") && board?.memberIds.includes(u.id))
    .map((u) => {
      const open = s.cards.filter((c) => !c.archived && !isDone(c) && c.assigneeIds.includes(u.id));
      const overdue = open.filter((c) => c.due && c.due < today).length;
      const onTeam = !!card.teamId && u.teamIds.includes(card.teamId);
      const title = u.title.toLowerCase();
      const skill = labelWords.some((w) => (KEYWORDS[w] ?? [w]).some((k) => title.includes(k)));
      const score = open.length + overdue * 2 - (onTeam ? 4 : 0) - (skill ? 3 : 0) + (u.role === "admin" ? 2 : 0);
      const why = [onTeam && tr("{team} team", { team: teamById(card.teamId)?.name ?? "" }), skill && tr("matching skills"), tr(open.length === 1 ? "{n} open task" : "{n} open tasks", { n: open.length })].filter(Boolean).join(", ");
      return { u, score, why };
    })
    .sort((a, b) => a.score - b.score);
  const best = candidates[0];
  if (!best) return null;
  return (
    <button
      type="button"
      onClick={() => s.setAssignees(card.id, [best.u.id])}
      className="mt-1.5 flex w-full items-center gap-2 rounded-lg border border-dashed border-brand/40 px-2.5 py-1.5 text-left text-xs hover:border-brand hover:bg-brand-soft/40"
      title={tr("Suggested from team, skills and current workload")}
    >
      <Icon name="sparkle" size={14} className="shrink-0 text-brand" />
      <span className="min-w-0">
        <span className="block font-semibold">{tr("Suggest: {name}", { name: best.u.name.split(" ")[0] })}</span>
        <span className="block truncate text-muted">{best.why}</span>
      </span>
    </button>
  );
}
