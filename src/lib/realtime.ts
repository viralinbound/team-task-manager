import {
  fromActivity,
  fromBoard,
  fromCard,
  fromClient,
  fromComment,
  fromDoc,
  fromMessage,
  fromNotification,
  fromPin,
  fromProfile,
  fromRequest,
  fromTimeEntry,
  type LiveData,
  type Row,
} from "./live";

/**
 * Live updates without reloading everything.
 * Each database change other people make (cards, comments, chat, ...) arrives from Supabase Realtime
 * and is applied to the data on screen directly. The database only sends a person the rows they are
 * allowed to read. When a change could affect what someone may see (their own role, a new project,
 * columns), `applyChange` returns null and the app does one full reload instead.
 */
export interface Change {
  table: string;
  eventType: "INSERT" | "UPDATE" | "DELETE";
  new: Row;
  old: Row;
}

type Keyed = { id: string };
const upsert = <T extends Keyed>(arr: T[], x: T, front = false): T[] => {
  const i = arr.findIndex((a) => a.id === x.id);
  if (i < 0) return front ? [x, ...arr] : [...arr, x];
  const copy = [...arr];
  copy[i] = x;
  return copy;
};
const drop = <T extends Keyed>(arr: T[], id: string): T[] => (arr.some((a) => a.id === id) ? arr.filter((a) => a.id !== id) : arr);

export function applyChange<D extends LiveData>(d: D, ch: Change): D | null {
  const del = ch.eventType === "DELETE";
  const row = del ? ch.old : ch.new;
  const id = row?.id as string | undefined;
  switch (ch.table) {
    case "cards": {
      if (!id) return null;
      if (del) return { ...d, cards: drop(d.cards, id) };
      if (!d.boards.some((b) => b.id === ch.new.board_id)) return null;
      const prev = d.cards.find((c) => c.id === id);
      return { ...d, cards: upsert(d.cards, fromCard(ch.new, prev?.comments ?? [])) };
    }
    case "comments": {
      if (del) return id ? { ...d, cards: d.cards.map((c) => (c.comments.some((m) => m.id === id) ? { ...c, comments: c.comments.filter((m) => m.id !== id) } : c)) } : null;
      const cardId = ch.new.card_id as string;
      const m = fromComment(ch.new);
      return { ...d, cards: d.cards.map((c) => (c.id === cardId ? { ...c, comments: upsert(c.comments, m) } : c)) };
    }
    case "notifications":
      if (del) return id ? { ...d, notifications: drop(d.notifications, id) } : null;
      if (ch.new.user_id !== d.currentUserId) return d;
      return { ...d, notifications: upsert(d.notifications, fromNotification(ch.new), true) };
    case "activity":
      if (del) return d;
      return { ...d, activity: upsert(d.activity, fromActivity(ch.new), true).slice(0, 300) };
    case "project_messages":
      if (del) return id ? { ...d, messages: drop(d.messages, id) } : null;
      return { ...d, messages: upsert(d.messages, fromMessage(ch.new)) };
    case "project_docs":
      if (del) return id ? { ...d, docs: drop(d.docs, id) } : null;
      return { ...d, docs: upsert(d.docs, fromDoc(ch.new)) };
    case "time_entries":
      if (del) return id ? { ...d, timeEntries: drop(d.timeEntries, id) } : null;
      return { ...d, timeEntries: upsert(d.timeEntries, fromTimeEntry(ch.new), true) };
    case "proof_pins":
      if (del) return id ? { ...d, pins: drop(d.pins, id) } : null;
      return { ...d, pins: upsert(d.pins, fromPin(ch.new)) };
    case "client_requests":
      if (del) return id ? { ...d, requests: drop(d.requests, id) } : null;
      return { ...d, requests: upsert(d.requests, fromRequest(ch.new), true) };
    case "clients":
      if (del) return id ? { ...d, clients: drop(d.clients, id) } : null;
      return { ...d, clients: upsert(d.clients, fromClient(ch.new)) };
    case "teams":
      if (del) return id ? { ...d, teams: drop(d.teams, id) } : null;
      return { ...d, teams: upsert(d.teams, { id: ch.new.id as string, name: ch.new.name as string, color: ch.new.color as string }) };
    case "labels":
      if (del) return id ? { ...d, labels: drop(d.labels, id) } : null;
      return { ...d, labels: upsert(d.labels, { id: ch.new.id as string, name: ch.new.name as string, color: ch.new.color as string }) };
    case "profiles": {
      if (del || !id) return null;
      const p = fromProfile(ch.new);
      const old = d.users.find((u) => u.id === id);
      // my own role, teams, company or permissions changed: what I may see changed too
      if (id === d.currentUserId && old && (old.role !== p.role || old.clientId !== p.clientId || JSON.stringify(old.permissions ?? {}) !== JSON.stringify(p.permissions ?? {}) || old.teamIds.join() !== p.teamIds.join()))
        return null;
      return { ...d, users: upsert(d.users, p) };
    }
    case "boards": {
      if (!id) return null;
      if (del) return { ...d, boards: drop(d.boards, id), lists: d.lists.filter((l) => l.boardId !== id), cards: d.cards.filter((c) => c.boardId !== id) };
      const prev = d.boards.find((b) => b.id === id);
      if (!prev) return null; // a project I can newly see: load its columns and tasks
      const next = fromBoard(ch.new, new Set(prev.starred ? [id] : []));
      return { ...d, boards: upsert(d.boards, next) };
    }
    default:
      return null; // columns, stars, templates, budgets ...: rare, reload
  }
}
