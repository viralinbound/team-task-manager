"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import type { Board, Doc } from "@/lib/types";
import { cn, timeAgo } from "@/lib/format";
import { Avatar, Button, Icon } from "./ui";
import { tr } from "@/lib/i18n";

/* ---------------- chat ---------------- */

/** Team chat for one project. Never shown to clients. */
export function ProjectChat({ board }: { board: Board }) {
  const s = useStore();
  const { userById } = useHelpers();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const messages = useMemo(() => s.messages.filter((m) => m.boardId === board.id).sort((a, b) => a.at.localeCompare(b.at)), [s.messages, board.id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const [editId, setEditId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const send = () => {
    if (!text.trim()) return;
    s.sendMessage(board.id, text);
    setText("");
  };

  return (
    <div className="flex h-[min(70dvh,640px)] flex-col rounded-2xl border border-line bg-surface">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="chat" className="text-brand" />
        <p className="text-sm font-semibold">{tr("Team chat")}</p>
        <span className="ml-auto flex items-center gap-1 text-[11px] text-faint">
          <Icon name="lock" size={11} /> {tr("Only the team sees this")}
        </span>
      </div>
      <div className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted">{tr("No messages yet. Quick questions about this project go here instead of WhatsApp.")}</p>}
        {messages.map((m, i) => {
          const who = userById(m.userId);
          const mine = m.userId === s.me.id;
          const grouped = i > 0 && messages[i - 1].userId === m.userId && new Date(m.at).getTime() - new Date(messages[i - 1].at).getTime() < 5 * 60_000;
          return (
            <div key={m.id} className={cn("group flex gap-2.5", mine && "flex-row-reverse")}>
              <span className={cn("w-8 shrink-0", grouped && "invisible")}>
                <Avatar user={who} size={30} />
              </span>
              <div className={cn("max-w-[75%]", mine && "text-right")}>
                {!grouped && (
                  <p className="mb-0.5 text-[11px] text-muted">
                    <span className="font-semibold text-ink-soft">{mine ? tr("You") : who?.name.split(" ")[0] ?? tr("Someone")}</span> · {timeAgo(m.at)}
                  </p>
                )}
                {editId === m.id ? (
                  <form
                    className="flex flex-col items-end gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      s.editMessage(m.id, draft);
                      setEditId(null);
                    }}
                  >
                    <textarea autoFocus value={draft} maxLength={4000} rows={2} onChange={(e) => setDraft(e.target.value)} className="w-64 max-w-full rounded-lg border border-line bg-surface px-2.5 py-1.5 text-left text-sm outline-none focus:border-brand" aria-label={tr("Edit message")} />
                    <span className="flex gap-1.5">
                      <Button size="sm" type="submit" disabled={!draft.trim()}>
                        {tr("Save")}
                      </Button>
                      <Button size="sm" variant="ghost" type="button" onClick={() => setEditId(null)}>
                        {tr("Cancel")}
                      </Button>
                    </span>
                  </form>
                ) : (
                  <div className={cn("inline-block rounded-2xl px-3 py-2 text-left text-sm whitespace-pre-wrap", mine ? "bg-brand text-white" : "bg-sunken text-ink")}>{m.text}</div>
                )}
                {m.editedAt && editId !== m.id && <span className="mx-1 text-[10px] text-faint">{tr("edited")}</span>}
                {mine && editId !== m.id && (
                  <button onClick={() => (setDraft(m.text), setEditId(m.id))} className="ml-1 text-[10px] text-faint opacity-0 group-hover:opacity-100 hover:text-ink focus:opacity-100">
                    {tr("Edit")}
                  </button>
                )}
                {(mine || s.me.role === "admin") && editId !== m.id && (
                  <button onClick={() => confirm(tr("Delete this message?")) && s.deleteMessage(m.id)} className="ml-1 text-[10px] text-faint opacity-0 group-hover:opacity-100 hover:text-urgent focus:opacity-100">
                    {tr("Delete")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          maxLength={4000}
          placeholder={tr("Message the team… (Enter to send, Shift+Enter for a new line)")}
          className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-brand"
          aria-label={tr("Message")}
        />
        <Button type="submit" disabled={!text.trim()}>
          {tr("Send")}
        </Button>
      </form>
    </div>
  );
}

/* ---------------- docs ---------------- */

/** Light formatting for docs: # headings, - bullets, **bold**, links. Escapes everything else. */
function render(md: string) {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer" class="text-brand underline">$1</a>');
  const out: string[] = [];
  let list = false;
  for (const line of md.split(/\r?\n/)) {
    const bullet = line.match(/^\s*[-*]\s+(.*)/);
    if (bullet) {
      if (!list) out.push('<ul class="list-disc space-y-1 pl-5">');
      list = true;
      out.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }
    if (list) {
      out.push("</ul>");
      list = false;
    }
    const h = line.match(/^(#{1,3})\s+(.*)/);
    if (h) out.push(`<h${h[1].length + 1} class="mt-4 mb-1 font-semibold ${h[1].length === 1 ? "text-xl" : "text-base"}">${inline(h[2])}</h${h[1].length + 1}>`);
    else if (line.trim()) out.push(`<p class="my-1.5">${inline(line)}</p>`);
  }
  if (list) out.push("</ul>");
  return out.join("");
}

export function DocView({ doc }: { doc: Doc }) {
  return <div className="text-sm leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: render(doc.body) || `<p class="text-muted">${tr("Empty page.")}</p>` }} />;
}

/** Written pages for a project (brief, specs, meeting notes). Team edits; pages can be shared with the client. */
export function ProjectDocs({ board }: { board: Board }) {
  const s = useStore();
  const { userById } = useHelpers();
  const docs = useMemo(() => s.docs.filter((d) => d.boardId === board.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [s.docs, board.id]);
  const [openId, setOpenId] = useState<string | null>(docs[0]?.id ?? null);
  const [editing, setEditing] = useState(false);
  const doc = docs.find((d) => d.id === openId) ?? null;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  useEffect(() => {
    if (doc) {
      setTitle(doc.title);
      setBody(doc.body);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);

  const save = () => {
    if (!doc) return;
    s.saveDoc(doc.id, { title: title.trim() || "Untitled page", body });
    setEditing(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr] [&>*]:min-w-0">
      <aside className="rounded-2xl border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-semibold">{tr("Pages")}</p>
          <button
            onClick={() => {
              const id = s.createDoc(board.id);
              setOpenId(id);
              setTitle("Untitled page");
              setBody("");
              setEditing(true);
            }}
            className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
          >
            <Icon name="plus" size={14} /> {tr("New page")}
          </button>
        </div>
        <ul className="max-h-[60dvh] divide-y divide-line overflow-y-auto">
          {docs.length === 0 && <li className="px-4 py-6 text-sm text-muted">{tr("No pages yet. Keep the brief, specs and meeting notes here.")}</li>}
          {docs.map((d) => (
            <li key={d.id}>
              <button onClick={() => (setOpenId(d.id), setEditing(false))} className={cn("w-full px-4 py-2.5 text-left hover:bg-canvas/60", d.id === openId && "bg-brand-soft/50")}>
                <span className="block truncate text-sm font-medium">{d.title}</span>
                <span className="flex items-center gap-1 text-[11px] text-muted">
                  {d.clientVisible ? (
                    <>
                      <Icon name="eye" size={11} /> {tr("Shared with client")}
                    </>
                  ) : (
                    <>
                      <Icon name="lock" size={11} /> {tr("Team only")}
                    </>
                  )}{" "}
                  · {timeAgo(d.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="rounded-2xl border border-line bg-surface">
        {!doc ? (
          <p className="px-6 py-16 text-center text-sm text-muted">{tr("Pick a page, or create a new one.")}</p>
        ) : editing ? (
          <div className="space-y-3 p-5">
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className="w-full border-0 bg-transparent font-display text-2xl font-semibold outline-none" aria-label={tr("Page title")} />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={18}
              maxLength={100000}
              placeholder={tr("Write here. Simple formatting:\n# Heading\n- bullet point\n**bold**\nLinks are clickable.")}
              className="w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 font-mono text-[13px] leading-relaxed outline-none focus:border-brand"
              aria-label={tr("Page text")}
            />
            <div className="flex items-center gap-2">
              <Button onClick={save}>{tr("Save")}</Button>
              <Button variant="ghost" onClick={() => (setEditing(false), setTitle(doc.title), setBody(doc.body))}>
                {tr("Cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="p-6">
            <div className="mb-4 flex flex-wrap items-start gap-3 border-b border-line pb-4">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-2xl font-semibold">{doc.title}</h2>
                <p className="text-xs text-muted">
                  {doc.updatedBy
                    ? tr("Edited {when} by {name}", { when: timeAgo(doc.updatedAt), name: userById(doc.updatedBy)?.name.split(" ")[0] ?? tr("someone") })
                    : tr("Edited {when}", { when: timeAgo(doc.updatedAt) })}
                </p>
              </div>
              {board.clientId && (
                <label className="flex items-center gap-2 rounded-lg border border-line px-3 py-1.5 text-xs font-semibold">
                  <input type="checkbox" checked={doc.clientVisible} onChange={(e) => s.saveDoc(doc.id, { clientVisible: e.target.checked })} className="accent-[var(--color-brand)]" />
                  {tr("Share with client")}
                </label>
              )}
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                {tr("Edit")}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (!confirm(tr("Delete “{name}”?", { name: doc.title }))) return;
                  s.deleteDoc(doc.id);
                  setOpenId(null);
                }}
              >
                {tr("Delete")}
              </Button>
            </div>
            <DocView doc={doc} />
          </div>
        )}
      </section>
    </div>
  );
}
