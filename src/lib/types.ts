export type Role = "admin" | "member" | "client" | "viewer";
export type Priority = "urgent" | "high" | "medium" | "low";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  teamIds: string[];
  clientId?: string;
  color: string;
  photo?: string;
  /** Live only: instant emails for assignments, mentions, approvals, requests. */
  emailAlerts?: boolean;
  /** Live only: the 9 am daily digest. */
  emailDigest?: boolean;
  /** Abilities an admin has switched off for this member (missing = allowed). */
  permissions?: Partial<Record<Permission, boolean>>;
}

/** What an admin can switch off per member. Admins can always do everything; clients use the portal. */
export type Permission = "create_projects" | "edit_projects" | "create_tasks" | "edit_all_tasks" | "delete_tasks" | "track_time" | "project_chat";
export const PERMISSIONS: { key: Permission; label: string; hint: string }[] = [
  { key: "create_projects", label: "Create projects", hint: "Start new projects" },
  { key: "edit_projects", label: "Edit projects", hint: "Rename projects, change members, columns, fields and automations" },
  { key: "create_tasks", label: "Create tasks", hint: "Add new tasks to their projects" },
  { key: "edit_all_tasks", label: "Edit every task", hint: "When off, they can only change tasks assigned to them, claimed by them or given out by them" },
  { key: "delete_tasks", label: "Delete tasks", hint: "Delete tasks for good (archiving stays allowed)" },
  { key: "track_time", label: "Time and budgets", hint: "Log time, see timesheets and hour budgets" },
  { key: "project_chat", label: "Project chat", hint: "Read and write in project chat" },
];

/** Someone invited who hasn't signed in yet. */
export interface Invite {
  email: string;
  name: string;
  role: Role;
  at: string;
}

export interface Team {
  id: string;
  name: string;
  color: string;
}

export interface Client {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  status: "active" | "paused" | "completed";
  color: string;
  industry: string;
  image?: string;
}

export interface Board {
  id: string;
  name: string;
  clientId?: string;
  color: string;
  memberIds: string[];
  starred?: boolean;
  cover?: string;
  description?: string;
  startDate?: string;
  dueDate?: string;
  status?: "active" | "on-hold" | "completed";
  /** Custom fields this project adds to every task. */
  fields?: FieldDef[];
  /** "When X happens, do Y" rules for this project. */
  automations?: Automation[];
}

export interface List {
  id: string;
  boardId: string;
  name: string;
  kind?: "requests" | "approval" | "done";
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  /** Subtask owner (optional). */
  assigneeId?: string;
  /** Subtask due date, YYYY-MM-DD (optional). */
  due?: string;
}

export type Repeat = "daily" | "weekly" | "monthly";

/** A project's own extra field, e.g. "Budget", "Platform", "Go-live date". */
export type FieldType = "text" | "number" | "date" | "select" | "checkbox";
export interface FieldDef {
  id: string;
  name: string;
  type: FieldType;
  /** choices for "select" */
  options?: string[];
}
export type FieldValue = string | number | boolean;

/** A proofing comment pinned to a spot on an image attachment (x, y are 0..1). */
export interface Pin {
  id: string;
  cardId: string;
  boardId: string;
  attachmentId: string;
  x: number;
  y: number;
  text: string;
  internal: boolean;
  resolved: boolean;
  userId: string;
  at: string;
}

/** Time someone spent on a task (internal; never shown to clients). */
export interface TimeEntry {
  id: string;
  cardId: string;
  boardId: string;
  userId: string;
  minutes: number;
  note: string;
  /** YYYY-MM-DD */
  spentOn: string;
  at: string;
}

export interface Comment {
  id: string;
  userId: string;
  text: string;
  internal: boolean;
  at: string;
  editedAt?: string;
}

export interface HistoryItem {
  at: string;
  userId: string;
  text: string;
}

export interface Card {
  id: string;
  boardId: string;
  listId: string;
  order: number;
  title: string;
  description: string;
  assigneeIds: string[];
  teamId?: string;
  claimedBy?: string;
  assignedBy: string;
  due?: string;
  priority: Priority;
  labels: string[];
  checklist: ChecklistItem[];
  comments: Comment[];
  clientVisible: boolean;
  archived?: boolean;
  createdAt: string;
  history: HistoryItem[];
  attachments: Attachment[];
  cover?: string;
  /** Re-create this task with the next due date when it is marked done. */
  repeat?: Repeat;
  /** Custom field values keyed by FieldDef.id. */
  custom?: Record<string, FieldValue>;
  /** Start date (YYYY-MM-DD) for the Timeline view. */
  start?: string;
}

/** A file on a task. Live: `path` points into the private "attachments" bucket. Demo: `url` is a local preview. */
export interface Attachment {
  id: string;
  name: string;
  size: string;
  type?: string;
  path?: string;
  url?: string;
  thumb?: string;
  /** A link to something stored elsewhere (Google Drive / Docs / Figma …) instead of an uploaded file. */
  link?: string;
}

export interface ClientRequest {
  id: string;
  clientId: string;
  boardId: string;
  title: string;
  description: string;
  priority: Priority;
  wantedBy?: string;
  status: "new" | "accepted" | "declined";
  by: string;
  at: string;
}

export interface Notification {
  id: string;
  userId: string;
  text: string;
  at: string;
  read: boolean;
  href: string;
  kind: "assigned" | "mention" | "comment" | "due" | "overdue" | "approval" | "request" | "team";
}

export interface Activity {
  id: string;
  at: string;
  userId: string;
  text: string;
  boardId?: string;
}

export interface Label {
  id: string;
  name: string;
  color: string;
}

/* ---------------- Version 3 ---------------- */

/** One automation rule on a project: when the trigger happens to a task, run the actions. */
export type AutomationTrigger = { type: "moved"; listId: string } | { type: "created" };
export type AutomationAction =
  | { type: "assign"; userId: string }
  | { type: "priority"; value: Priority }
  | { type: "label"; labelId: string }
  | { type: "notify"; userId: string }
  | { type: "move"; listId: string }
  | { type: "due_in"; days: number }
  | { type: "share"; value: boolean };
export interface Automation {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  actions: AutomationAction[];
}

/** Team chat message on a project (never shown to clients). */
export interface Message {
  id: string;
  boardId: string;
  userId: string;
  text: string;
  at: string;
  editedAt?: string;
}

/** A written page on a project (brief, meeting notes, specs); can be shared with the client. */
export interface Doc {
  id: string;
  boardId: string;
  title: string;
  body: string;
  clientVisible: boolean;
  updatedBy?: string;
  updatedAt: string;
}

/** Internal money figures (team only). `id` equals the client / project id. */
export interface ClientBudget {
  id: string;
  budgetHours?: number;
  hourlyRate?: number;
}
export interface ProjectBudget {
  id: string;
  budgetHours?: number;
}

/** Public API key (admins). Only the hash is stored; the key is shown once. */
export interface ApiKey {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  revoked: boolean;
  createdBy?: string;
  at: string;
  lastUsedAt?: string;
}

/** Settings only the person themself can see. */
export interface MyPrivate {
  calendarToken: string;
  phone?: string;
  whatsappAlerts: boolean;
}
