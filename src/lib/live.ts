import { supabase } from "./supabase/client";
import type { Activity, ApiKey, Attachment, Board, Card, Client, ClientBudget, ClientRequest, Comment, Doc, Invite, Label, List, Message, MyPrivate, Notification, Pin, ProjectBudget, Team, TimeEntry, User } from "./types";
import type { ProjectTemplate } from "./templates";

/**
 * The bridge between the app's in-memory data and the database.
 *  - loadAll(): reads everything this person is allowed to see (the database filters it)
 *  - pushChanges(): compares before/after and writes only the rows that changed
 * The screens never talk to the database directly, so the demo and the live app share every screen.
 */

export interface LiveData {
  users: User[];
  teams: Team[];
  clients: Client[];
  boards: Board[];
  lists: List[];
  cards: Card[];
  labels: Label[];
  requests: ClientRequest[];
  notifications: Notification[];
  activity: Activity[];
  templates: ProjectTemplate[];
  timeEntries: TimeEntry[];
  pins: Pin[];
  messages: Message[];
  docs: Doc[];
  clientBudgets: ClientBudget[];
  projectBudgets: ProjectBudget[];
  apiKeys: ApiKey[];
  myPrivate: MyPrivate | null;
  invites: Invite[];
  currentUserId: string;
}

export type Row = Record<string, unknown>;
const u = <T>(v: T | null | undefined) => (v === null ? undefined : v) as T | undefined;

/* ---------------- database row -> app object ---------------- */
export const fromProfile = (r: Row): User => ({
  id: r.id as string,
  name: (r.name as string) || (r.email as string),
  email: r.email as string,
  role: r.role as User["role"],
  title: r.title as string,
  teamIds: (r.team_ids as string[]) ?? [],
  clientId: u(r.client_id as string),
  color: r.color as string,
  photo: u(r.photo as string),
  emailAlerts: r.email_alerts !== false,
  emailDigest: r.email_digest !== false,
  permissions: (r.permissions as User["permissions"]) ?? {},
});
export const fromClient = (r: Row): Client => ({
  id: r.id as string,
  name: r.name as string,
  contact: r.contact as string,
  phone: r.phone as string,
  email: r.email as string,
  status: r.status as Client["status"],
  color: r.color as string,
  industry: r.industry as string,
  image: u(r.image as string),
});
export const fromBoard = (r: Row, stars: Set<string>): Board => ({
  id: r.id as string,
  name: r.name as string,
  clientId: u(r.client_id as string),
  color: r.color as string,
  memberIds: (r.member_ids as string[]) ?? [],
  starred: stars.has(r.id as string),
  cover: u(r.cover as string),
  description: u(r.description as string),
  startDate: u(r.start_date as string),
  dueDate: u(r.due_date as string),
  status: r.status as Board["status"],
  fields: (r.fields as Board["fields"]) ?? [],
  automations: (r.automations as Board["automations"]) ?? [],
});
export const fromList = (r: Row): List => ({ id: r.id as string, boardId: r.board_id as string, name: r.name as string, kind: u(r.kind as List["kind"]) });
export const fromCard = (r: Row, comments: Comment[]): Card => ({
  id: r.id as string,
  boardId: r.board_id as string,
  listId: r.list_id as string,
  order: r.position as number,
  title: r.title as string,
  description: r.description as string,
  assigneeIds: (r.assignee_ids as string[]) ?? [],
  teamId: u(r.team_id as string),
  claimedBy: u(r.claimed_by as string),
  assignedBy: (r.assigned_by as string) ?? "",
  due: u(r.due as string),
  priority: r.priority as Card["priority"],
  labels: (r.labels as string[]) ?? [],
  checklist: (r.checklist as Card["checklist"]) ?? [],
  comments,
  clientVisible: r.client_visible as boolean,
  archived: r.archived as boolean,
  createdAt: r.created_at as string,
  history: (r.history as Card["history"]) ?? [],
  attachments: (r.attachments as Card["attachments"]) ?? [],
  cover: u(r.cover as string),
  repeat: u(r.repeat as Card["repeat"]),
  custom: (r.custom as Card["custom"]) ?? {},
  start: u(r.start as string),
});
export const fromComment = (r: Row): Comment => ({ id: r.id as string, userId: r.user_id as string, text: r.text as string, internal: r.internal as boolean, at: r.created_at as string, editedAt: u(r.edited_at as string) });
export const fromMessage = (m: Row): Message => ({ id: m.id as string, boardId: m.board_id as string, userId: m.user_id as string, text: m.text as string, at: m.created_at as string, editedAt: u(m.edited_at as string) });
export const fromDoc = (d: Row): Doc => ({
  id: d.id as string,
  boardId: d.board_id as string,
  title: d.title as string,
  body: (d.body as string) ?? "",
  clientVisible: !!d.client_visible,
  updatedBy: u(d.updated_by as string),
  updatedAt: d.updated_at as string,
});
export const fromTimeEntry = (e: Row): TimeEntry => ({
  id: e.id as string,
  cardId: e.card_id as string,
  boardId: e.board_id as string,
  userId: e.user_id as string,
  minutes: e.minutes as number,
  note: (e.note as string) ?? "",
  spentOn: e.spent_on as string,
  at: e.created_at as string,
});
export const fromPin = (p: Row): Pin => ({
  id: p.id as string,
  cardId: p.card_id as string,
  boardId: p.board_id as string,
  attachmentId: p.attachment_id as string,
  x: p.x as number,
  y: p.y as number,
  text: p.text as string,
  internal: p.internal as boolean,
  resolved: p.resolved as boolean,
  userId: p.user_id as string,
  at: p.created_at as string,
});
export const fromRequest = (r: Row): ClientRequest => ({
  id: r.id as string,
  clientId: r.client_id as string,
  boardId: r.board_id as string,
  title: r.title as string,
  description: r.description as string,
  priority: r.priority as ClientRequest["priority"],
  wantedBy: u(r.wanted_by as string),
  status: r.status as ClientRequest["status"],
  by: (r.created_by as string) ?? "",
  at: r.created_at as string,
});
export const fromNotification = (r: Row): Notification => ({
  id: r.id as string,
  userId: r.user_id as string,
  text: r.text as string,
  at: r.created_at as string,
  read: r.read as boolean,
  href: r.href as string,
  kind: r.kind as Notification["kind"],
});
export const fromActivity = (r: Row): Activity => ({ id: r.id as string, at: r.created_at as string, userId: (r.user_id as string) ?? "", text: r.text as string, boardId: u(r.board_id as string) });

/* ---------------- app object -> database row ---------------- */
const n = <T>(v: T | undefined) => (v === undefined || v === "" ? null : v);
const toRow = {
  teams: (t: Team) => ({ id: t.id, name: t.name, color: t.color }),
  labels: (l: Label) => ({ id: l.id, name: l.name, color: l.color }),
  clients: (c: Client) => ({ id: c.id, name: c.name, contact: c.contact, phone: c.phone, email: c.email, status: c.status, color: c.color, industry: c.industry, image: n(c.image) }),
  boards: (b: Board) => ({
    id: b.id,
    name: b.name,
    client_id: n(b.clientId),
    color: b.color,
    member_ids: b.memberIds,
    cover: n(b.cover),
    description: n(b.description),
    start_date: n(b.startDate),
    due_date: n(b.dueDate),
    status: b.status ?? "active",
    fields: b.fields ?? [],
    automations: b.automations ?? [],
  }),
  lists: (l: List, position: number) => ({ id: l.id, board_id: l.boardId, name: l.name, kind: n(l.kind), position }),
  cards: (c: Card) => ({
    id: c.id,
    board_id: c.boardId,
    list_id: c.listId,
    position: c.order,
    title: c.title,
    description: c.description,
    assignee_ids: c.assigneeIds,
    team_id: n(c.teamId),
    claimed_by: n(c.claimedBy),
    assigned_by: n(c.assignedBy),
    due: n(c.due),
    priority: c.priority,
    labels: c.labels,
    checklist: c.checklist,
    history: c.history,
    attachments: c.attachments,
    client_visible: c.clientVisible,
    archived: !!c.archived,
    cover: n(c.cover),
    repeat: n(c.repeat),
    custom: c.custom ?? {},
    start: n(c.start),
  }),
  requests: (r: ClientRequest) => ({ id: r.id, client_id: r.clientId, board_id: r.boardId, title: r.title, description: r.description, priority: r.priority, wanted_by: n(r.wantedBy), status: r.status }),
  notifications: (x: Notification) => ({ id: x.id, user_id: x.userId, text: x.text, href: x.href, kind: x.kind, read: x.read }),
  activity: (a: Activity) => ({ id: a.id, text: a.text, board_id: n(a.boardId) }),
  templates: (t: ProjectTemplate) => ({ id: t.id, name: t.name, blurb: t.blurb, lists: t.lists, cards: t.cards ?? [], fields: t.fields ?? [] }),
  timeEntries: (e: TimeEntry) => ({ id: e.id, card_id: e.cardId, board_id: e.boardId, minutes: e.minutes, note: e.note, spent_on: e.spentOn }),
  profiles: (p: User) => ({ name: p.name, title: p.title, photo: n(p.photo), color: p.color, email_alerts: p.emailAlerts !== false, email_digest: p.emailDigest !== false }),
  /** What an admin may change on someone else. */
  adminProfiles: (p: User) => ({ name: p.name, title: p.title, role: p.role, team_ids: p.teamIds, client_id: n(p.clientId), permissions: p.permissions ?? {} }),
};

/* ---------------- read ---------------- */
async function all(table: string, order?: string, asc = true) {
  let q = supabase().from(table).select("*");
  if (order) q = q.order(order, { ascending: asc });
  const { data, error } = await q;
  if (error) throw new Error(`${table}: ${error.message}`);
  return (data ?? []) as Row[];
}

/** Like all(), but a missing table (migration not applied yet) gives an empty list instead of breaking the app. */
async function soft(table: string, order?: string, asc = true) {
  try {
    return await all(table, order, asc);
  } catch (e) {
    console.warn(`[workboard] ${e instanceof Error ? e.message : e}`);
    return [] as Row[];
  }
}

const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));

/** Version 3 data, loaded separately so older databases still work. */
async function loadExtras(userId: string) {
  const [messages, docs, clientBudgets, projectBudgets, apiKeys, priv, invites] = await Promise.all([
    soft("project_messages", "created_at"),
    soft("project_docs", "created_at"),
    soft("client_budgets"),
    soft("project_budgets"),
    soft("api_keys", "created_at", false),
    soft("user_private"),
    soft("invites", "created_at", false), // admins only; everyone else gets an empty list
  ]);
  const mine = priv.find((p) => p.user_id === userId);
  return {
    messages: messages.map(fromMessage),
    docs: docs.map(fromDoc),
    invites: invites.map((i) => ({ email: i.email as string, name: (i.name as string) ?? "", role: i.role as Invite["role"], at: i.created_at as string })),
    clientBudgets: clientBudgets.map((b) => ({ id: b.client_id as string, budgetHours: num(b.budget_hours), hourlyRate: num(b.hourly_rate) })),
    projectBudgets: projectBudgets.map((b) => ({ id: b.board_id as string, budgetHours: num(b.budget_hours) })),
    apiKeys: apiKeys.map((k) => ({
      id: k.id as string,
      name: k.name as string,
      prefix: k.prefix as string,
      keyHash: k.key_hash as string,
      revoked: !!k.revoked,
      createdBy: u(k.created_by as string),
      at: k.created_at as string,
      lastUsedAt: u(k.last_used_at as string),
    })),
    myPrivate: mine ? { calendarToken: mine.calendar_token as string, phone: u(mine.phone as string), whatsappAlerts: !!mine.whatsapp_alerts } : null,
  };
}

export async function loadAll(userId: string): Promise<LiveData> {
  const [profiles, teams, clients, boards, stars, lists, cards, comments, labels, requests, notifications, templates, timeEntries, pins, activity] = await Promise.all([
    all("profiles", "created_at"),
    all("teams", "created_at"),
    all("clients", "created_at"),
    all("boards", "created_at"),
    all("board_stars"),
    all("lists", "position"),
    all("cards", "position"),
    all("comments", "created_at"),
    all("labels", "name"),
    all("client_requests", "created_at", false),
    all("notifications", "created_at", false),
    all("project_templates", "created_at"),
    all("time_entries", "spent_on", false),
    all("proof_pins", "created_at"),
    supabase()
      .from("activity")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(300)
      .then(({ data, error }) => {
        if (error) throw new Error(`activity: ${error.message}`);
        return (data ?? []) as Row[];
      }),
  ]);
  const starSet = new Set(stars.filter((s) => s.user_id === userId).map((s) => s.board_id as string));
  const byCard = new Map<string, Comment[]>();
  comments.forEach((c) => byCard.set(c.card_id as string, [...(byCard.get(c.card_id as string) ?? []), fromComment(c)]));
  return {
    users: profiles.map(fromProfile),
    teams: teams.map((t) => ({ id: t.id as string, name: t.name as string, color: t.color as string })),
    clients: clients.map(fromClient),
    boards: boards.map((b) => fromBoard(b, starSet)),
    lists: lists.map(fromList),
    cards: cards.map((c) => fromCard(c, byCard.get(c.id as string) ?? [])),
    labels: labels.map((l) => ({ id: l.id as string, name: l.name as string, color: l.color as string })),
    requests: requests.map(fromRequest),
    notifications: notifications.map(fromNotification),
    activity: activity.map(fromActivity),
    templates: templates.map((t) => ({
      id: t.id as string,
      name: t.name as string,
      blurb: (t.blurb as string) || "Saved from a project",
      lists: (t.lists as ProjectTemplate["lists"]) ?? [],
      starter: [],
      cards: (t.cards as ProjectTemplate["cards"]) ?? [],
      fields: (t.fields as ProjectTemplate["fields"]) ?? [],
      saved: true,
      createdBy: u(t.created_by as string),
    })),
    timeEntries: timeEntries.map(fromTimeEntry),
    pins: pins.map(fromPin),
    ...(await loadExtras(userId)),
    currentUserId: userId,
  };
}

/* ---------------- write: only what changed ---------------- */
type Keyed = { id: string };
function changes<T extends Keyed>(before: T[], after: T[], strip?: (x: T) => unknown) {
  const prev = new Map(before.map((x) => [x.id, x]));
  const added: T[] = [];
  const updated: T[] = [];
  const nowIds = new Set(after.map((x) => x.id));
  const removed = before.filter((x) => !nowIds.has(x.id));
  for (const x of after) {
    const p = prev.get(x.id);
    if (!p) added.push(x);
    else if (p !== x && JSON.stringify(strip ? strip(p) : p) !== JSON.stringify(strip ? strip(x) : x)) updated.push(x);
  }
  return { added, updated, removed };
}

async function check<T>(p: PromiseLike<{ error: { message: string } | null; data?: T }>, what: string) {
  const { error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
}

export async function pushChanges(before: LiveData, after: LiveData, role: User["role"]) {
  const sb = supabase();
  const me = after.currentUserId;
  const isStaff = role === "admin" || role === "member";

  // Order matters: parents before children.
  const simple = async <T extends Keyed>(table: string, key: keyof LiveData, map: (x: T) => Row, canUpdate = true) => {
    const { added, updated } = changes(before[key] as unknown as T[], after[key] as unknown as T[]);
    if (added.length) await check(sb.from(table).insert(added.map(map)), `add ${table}`);
    if (canUpdate) for (const x of updated) await check(sb.from(table).update(map(x)).eq("id", x.id), `update ${table}`);
  };

  await simple<Team>("teams", "teams", toRow.teams);
  await simple<Label>("labels", "labels", toRow.labels);
  await simple<Client>("clients", "clients", toRow.clients);

  // profile: your own name/title/photo; an admin can also change other people's role, teams and permissions
  const myBefore = before.users.find((x) => x.id === me);
  const myAfter = after.users.find((x) => x.id === me);
  if (myBefore && myAfter && JSON.stringify(toRow.profiles(myBefore)) !== JSON.stringify(toRow.profiles(myAfter))) {
    await check(sb.from("profiles").update(toRow.profiles(myAfter)).eq("id", me), "update profile");
  }
  if (role === "admin") {
    for (const p of changes(before.users, after.users).updated) {
      if (p.id === me) continue;
      const old = before.users.find((x) => x.id === p.id)!;
      if (JSON.stringify(toRow.adminProfiles(old)) !== JSON.stringify(toRow.adminProfiles(p)))
        await check(sb.from("profiles").update(toRow.adminProfiles(p)).eq("id", p.id), "update person");
    }
    const kept = new Set(after.invites.map((i) => i.email));
    const cancelled = before.invites.filter((i) => !kept.has(i.email)).map((i) => i.email);
    if (cancelled.length) await check(sb.from("invites").delete().in("email", cancelled), "cancel invite");
  }

  // boards, with stars kept apart because they are per person
  const b = changes(before.boards, after.boards, ({ starred, ...rest }) => rest);
  if (b.added.length) await check(sb.from("boards").insert(b.added.map((x) => ({ ...toRow.boards(x), created_by: me }))), "add project");
  for (const x of b.updated) await check(sb.from("boards").update(toRow.boards(x)).eq("id", x.id), "update project");
  const starBefore = new Set(before.boards.filter((x) => x.starred).map((x) => x.id));
  for (const x of after.boards) {
    if (x.starred && !starBefore.has(x.id)) await check(sb.from("board_stars").insert({ user_id: me, board_id: x.id }), "star");
    if (!x.starred && starBefore.has(x.id)) await check(sb.from("board_stars").delete().eq("user_id", me).eq("board_id", x.id), "unstar");
  }

  // lists keep their order through a position number
  const pos = (lists: List[], l: List) => lists.filter((x) => x.boardId === l.boardId).indexOf(l);
  const l = changes(before.lists, after.lists);
  if (l.added.length) await check(sb.from("lists").insert(l.added.map((x) => toRow.lists(x, pos(after.lists, x)))), "add list");
  // a column also counts as changed when its place among the project's columns moved
  const beforeList = new Map(before.lists.map((x) => [x.id, x]));
  const moved = after.lists.filter((x) => {
    const o = beforeList.get(x.id);
    return o && !l.updated.includes(x) && pos(before.lists, o) !== pos(after.lists, x);
  });
  for (const x of [...l.updated, ...moved]) await check(sb.from("lists").update(toRow.lists(x, pos(after.lists, x))).eq("id", x.id), "update list");

  // cards, comments kept apart (own table, so internal ones can be hidden)
  const c = changes(before.cards, after.cards, ({ comments, ...rest }) => rest);
  if (c.added.length) await check(sb.from("cards").insert(c.added.map(toRow.cards)), "add task");
  if (isStaff) for (const x of c.updated) await check(sb.from("cards").update(toRow.cards(x)).eq("id", x.id), "update task");

  const oldComments = new Map(before.cards.flatMap((x) => x.comments.map((m) => [m.id, m] as const)));
  const newComments = after.cards.flatMap((x) => x.comments.filter((m) => !oldComments.has(m.id)).map((m) => ({ id: m.id, card_id: x.id, board_id: x.boardId, user_id: me, text: m.text, internal: m.internal })));
  if (newComments.length) await check(sb.from("comments").insert(newComments), "add comment");
  for (const x of after.cards)
    for (const m of x.comments) {
      const o = oldComments.get(m.id);
      if (o && o !== m && o.text !== m.text && m.userId === me)
        await check(sb.from("comments").update({ text: m.text, edited_at: m.editedAt ?? new Date().toISOString() }).eq("id", m.id), "edit comment");
    }
  const cardsGone = new Set(c.removed.map((x) => x.id));
  const keptComments = new Set(after.cards.flatMap((x) => x.comments.map((m) => m.id)));
  const droppedComments = before.cards.filter((x) => !cardsGone.has(x.id)).flatMap((x) => x.comments.filter((m) => !keptComments.has(m.id)).map((m) => m.id));
  if (droppedComments.length) await check(sb.from("comments").delete().in("id", droppedComments), "delete comment");

  await simple<ClientRequest>("client_requests", "requests", toRow.requests, isStaff);
  const rq = changes(before.requests, after.requests);
  if (isStaff && rq.removed.length) await check(sb.from("client_requests").delete().in("id", rq.removed.map((x) => x.id)), "delete request");

  // notifications: send new ones; only your own can be marked read
  const nt = changes(before.notifications, after.notifications);
  if (nt.added.length) await check(sb.from("notifications").insert(nt.added.map(toRow.notifications)), "notify");
  const mine = nt.updated.filter((x) => x.userId === me);
  const readIds = mine.filter((x) => x.read).map((x) => x.id);
  if (readIds.length) await check(sb.from("notifications").update({ read: true }).in("id", readIds), "mark read");
  const clearIds = nt.removed.filter((x) => x.userId === me).map((x) => x.id);
  if (clearIds.length) await check(sb.from("notifications").delete().in("id", clearIds), "clear notifications");

  const ac = changes(before.activity, after.activity);
  if (ac.added.length) await check(sb.from("activity").insert(ac.added.map(toRow.activity)), "log");

  const pn = changes(before.pins, after.pins);
  if (pn.added.length)
    await check(
      sb.from("proof_pins").insert(pn.added.map((p) => ({ id: p.id, card_id: p.cardId, board_id: p.boardId, attachment_id: p.attachmentId, x: p.x, y: p.y, text: p.text, internal: p.internal, user_id: me }))),
      "add pin",
    );
  for (const p of pn.updated) await check(sb.from("proof_pins").update({ resolved: p.resolved }).eq("id", p.id), "resolve pin");
  if (pn.removed.length) await check(sb.from("proof_pins").delete().in("id", pn.removed.map((p) => p.id)), "remove pin");

  /* ---- Version 3 ---- */
  if (isStaff) {
    const ms = changes(before.messages, after.messages);
    if (ms.added.length) await check(sb.from("project_messages").insert(ms.added.map((m) => ({ id: m.id, board_id: m.boardId, user_id: me, text: m.text }))), "send message");
    for (const m of ms.updated)
      if (m.userId === me) await check(sb.from("project_messages").update({ text: m.text, edited_at: m.editedAt ?? new Date().toISOString() }).eq("id", m.id), "edit message");
    if (ms.removed.length) await check(sb.from("project_messages").delete().in("id", ms.removed.map((m) => m.id)), "delete message");

    const dc = changes(before.docs, after.docs);
    const docRow = (d: Doc) => ({ id: d.id, board_id: d.boardId, title: d.title, body: d.body, client_visible: d.clientVisible, updated_by: me, updated_at: new Date().toISOString() });
    if (dc.added.length) await check(sb.from("project_docs").insert(dc.added.map(docRow)), "add doc");
    for (const d of dc.updated) await check(sb.from("project_docs").update(docRow(d)).eq("id", d.id), "save doc");
    if (dc.removed.length) await check(sb.from("project_docs").delete().in("id", dc.removed.map((d) => d.id)), "delete doc");
  }
  if (role === "admin") {
    const cb = changes(before.clientBudgets, after.clientBudgets);
    for (const b of [...cb.added, ...cb.updated])
      await check(sb.from("client_budgets").upsert({ client_id: b.id, budget_hours: b.budgetHours ?? null, hourly_rate: b.hourlyRate ?? null, updated_at: new Date().toISOString() }), "save client budget");
    const pb = changes(before.projectBudgets, after.projectBudgets);
    for (const b of [...pb.added, ...pb.updated]) await check(sb.from("project_budgets").upsert({ board_id: b.id, budget_hours: b.budgetHours ?? null, updated_at: new Date().toISOString() }), "save project budget");

    const ak = changes(before.apiKeys, after.apiKeys);
    if (ak.added.length) await check(sb.from("api_keys").insert(ak.added.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, key_hash: k.keyHash, created_by: me }))), "create API key");
    for (const k of ak.updated) await check(sb.from("api_keys").update({ revoked: k.revoked, name: k.name }).eq("id", k.id), "update API key");
    if (ak.removed.length) await check(sb.from("api_keys").delete().in("id", ak.removed.map((k) => k.id)), "delete API key");
  }
  if (after.myPrivate && JSON.stringify(after.myPrivate) !== JSON.stringify(before.myPrivate)) {
    const p = after.myPrivate;
    await check(sb.from("user_private").upsert({ user_id: me, calendar_token: p.calendarToken, phone: p.phone ?? null, whatsapp_alerts: p.whatsappAlerts, updated_at: new Date().toISOString() }), "save private settings");
  }

  if (isStaff) {
    const tp = changes(before.templates, after.templates);
    if (tp.added.length) await check(sb.from("project_templates").insert(tp.added.map(toRow.templates)), "save template");
    for (const x of tp.updated) await check(sb.from("project_templates").update(toRow.templates(x)).eq("id", x.id), "update template");
    if (tp.removed.length) await check(sb.from("project_templates").delete().in("id", tp.removed.map((x) => x.id)), "delete template");

    const te = changes(before.timeEntries, after.timeEntries);
    if (te.added.length) await check(sb.from("time_entries").insert(te.added.map(toRow.timeEntries)), "log time");
    for (const x of te.updated) await check(sb.from("time_entries").update({ minutes: x.minutes, note: x.note, spent_on: x.spentOn }).eq("id", x.id), "edit time");
    if (te.removed.length) await check(sb.from("time_entries").delete().in("id", te.removed.map((x) => x.id)), "remove time");
  }

  // Deletions last, children before parents (a deleted project takes its columns and tasks with it).
  if (isStaff) {
    const goneBoards = new Set(b.removed.map((x) => x.id));
    const cardIds = c.removed.filter((x) => !goneBoards.has(x.boardId)).map((x) => x.id);
    if (cardIds.length) await check(sb.from("cards").delete().in("id", cardIds), "delete task");
    const listIds = l.removed.filter((x) => !goneBoards.has(x.boardId)).map((x) => x.id);
    if (listIds.length) await check(sb.from("lists").delete().in("id", listIds), "delete column");
    if (goneBoards.size) await check(sb.from("boards").delete().in("id", [...goneBoards]), "delete project");
    const lb = changes(before.labels, after.labels);
    if (lb.removed.length) await check(sb.from("labels").delete().in("id", lb.removed.map((x) => x.id)), "delete label");
  }
  if (role === "admin") {
    const cl = changes(before.clients, after.clients);
    if (cl.removed.length) await check(sb.from("clients").delete().in("id", cl.removed.map((x) => x.id)), "delete client");
    const tm = changes(before.teams, after.teams);
    if (tm.removed.length) await check(sb.from("teams").delete().in("id", tm.removed.map((x) => x.id)), "delete team");
  }
}

/** Clients approve or send back work through a checked database function, not a direct edit. */
export async function clientReview(cardId: string, approve: boolean) {
  await check(supabase().rpc("client_review", { p_card: cardId, p_approve: approve }), "review");
}

/** Save an invite. When that email signs in, they get this role (or right away if they already have). */
export async function saveInvite(x: Omit<User, "id" | "photo">, invitedBy: string) {
  await check(
    supabase()
      .from("invites")
      .upsert({ email: x.email.trim().toLowerCase(), name: x.name, role: x.role, title: x.title, team_ids: x.teamIds, client_id: x.clientId ?? null, color: x.color, invited_by: invitedBy }),
    "invite",
  );
}

/* ---------------- files ---------------- */
export const fileSize = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

const safeName = (name: string) => name.normalize("NFKD").replace(/[^\w.\-]+/g, "-").replace(/-+/g, "-").slice(-80) || "file";

/** Upload a task file into the private bucket at <board>/<card>/<id>-<name>. */
export async function uploadAttachment(boardId: string, cardId: string, file: File): Promise<Attachment> {
  const id = crypto.randomUUID();
  const path = `${boardId}/${cardId}/${id}-${safeName(file.name)}`;
  const { error } = await supabase().storage.from("attachments").upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(`upload ${file.name}: ${error.message}`);
  return { id, name: file.name, size: fileSize(file.size), type: file.type || undefined, path };
}

/** Short-lived download link for a private task file (cached for its lifetime). */
const signed = new Map<string, { url: string; until: number }>();
export async function attachmentUrl(path: string): Promise<string> {
  const hit = signed.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  const { data, error } = await supabase().storage.from("attachments").createSignedUrl(path, 3600);
  if (error || !data) throw new Error(error?.message ?? "no link");
  signed.set(path, { url: data.signedUrl, until: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

export async function removeAttachment(path: string) {
  const { error } = await supabase().storage.from("attachments").remove([path]);
  if (error) throw new Error(`remove file: ${error.message}`);
}

/** Profile photo into the public "avatars" bucket; returns its public URL. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase().storage.from("avatars").upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(`photo: ${error.message}`);
  return supabase().storage.from("avatars").getPublicUrl(path).data.publicUrl;
}
