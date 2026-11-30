"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import type { Attachment, Card } from "@/lib/types";
import { Icon } from "./ui";
import { ProofViewer } from "./ProofViewer";
import { tr } from "@/lib/i18n";

const isImage = (a: Attachment) => (a.type ?? "").startsWith("image/") || /\.(png|jpe?g|gif|webp|avif)$/i.test(a.name);

/** Image preview: a signed link from private storage when live, the stored thumb in the demo. */
function Thumb({ a }: { a: Attachment }) {
  const s = useStore();
  const [src, setSrc] = useState(a.thumb ?? "");
  useEffect(() => {
    let on = true;
    if (!a.thumb && isImage(a)) s.fileUrl(a).then((u) => on && setSrc(u)).catch(() => {});
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.id]);
  if (!src)
    return (
      <span className="grid h-11 w-14 shrink-0 place-items-center rounded-md bg-sunken text-muted">
        <Icon name="clip" size={18} />
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="h-11 w-14 shrink-0 rounded-md object-cover" />;
}

export function Attachments({ card, canEdit }: { card: Card; canEdit: boolean }) {
  const s = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [proof, setProof] = useState<Attachment | null>(null);
  const [linking, setLinking] = useState(false);
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState("");
  const client = s.me.role === "client";
  const openPins = (a: Attachment) => s.pins.filter((p) => p.attachmentId === a.id && p.cardId === card.id && !p.resolved && (!client || !p.internal)).length;

  const add = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    await s.attachFiles(card.id, files);
    setBusy(false);
  };

  const open = async (a: Attachment) => {
    // Open the tab first (inside the click) so pop-up blockers allow it, then point it at the signed link.
    const w = window.open("", "_blank");
    try {
      const url = await s.fileUrl(a);
      if (w) w.location.href = url;
      else window.location.href = url;
    } catch {
      w?.close();
    }
  };

  if (!canEdit && card.attachments.length === 0) return null;

  return (
    <section
      onDragOver={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        if (!canEdit) return;
        e.preventDefault();
        setDrag(false);
        add(Array.from(e.dataTransfer.files));
      }}
      className={drag ? "rounded-xl ring-2 ring-brand ring-offset-4" : undefined}
    >
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-wide text-faint uppercase">{tr("Attachments")} {card.attachments.length > 0 && `(${card.attachments.length})`}</h3>
        {canEdit && (
          <span className="flex items-center gap-3">
          <button type="button" onClick={() => setLinking((v) => !v)} className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline">
            <Icon name="clip" size={14} /> {tr("Add link")}
          </button>
          <button type="button" onClick={() => input.current?.click()} disabled={busy} className="flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-50">
            <Icon name={busy ? "clock" : "plus"} size={14} /> {busy ? tr("Uploading…") : tr("Add file")}
          </button>
          </span>
        )}
        <input
          ref={input}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {linking && canEdit && (
        <form
          className="mb-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const u = new URL(link.trim());
              if (!/^https?:$/.test(u.protocol)) throw new Error();
            } catch {
              setLinkError(tr("Paste a full link starting with {prefix}", { prefix: "https://" }));
              return;
            }
            s.addLink(card.id, link);
            setLink("");
            setLinkError("");
            setLinking(false);
          }}
        >
          <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder={tr("Paste a Google Drive, Docs, Sheets, Figma or Dropbox link")} className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-brand" aria-label={tr("Link")} />
          <button type="submit" className="h-9 rounded-lg border border-line px-3 text-xs font-semibold hover:border-brand hover:text-brand">
            {tr("Add")}
          </button>
        </form>
      )}
      {linkError && <p className="mb-2 text-xs text-urgent">{linkError}</p>}
      {card.attachments.length === 0 ? (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="w-full rounded-lg border border-dashed border-line-strong px-4 py-4 text-center text-xs text-muted hover:border-brand hover:text-brand"
        >
          {tr("Drop files here or click to upload (up to 25 MB each)")}
        </button>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {card.attachments.map((a) => (
            <li key={a.id} className="group flex items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:border-line-strong">
              <button type="button" onClick={() => open(a)} className="flex min-w-0 flex-1 items-center gap-3 text-left" title={tr("Open {name}", { name: a.name })}>
                <Thumb a={a} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{a.name}</span>
                  <span className="text-xs text-faint">
                    {a.link ? `${tr("Link")} · ${a.size}` : `${a.name.split(".").pop()?.toUpperCase()} · ${a.size}`}
                  </span>
                </span>
              </button>
              {isImage(a) && (
                <button
                  type="button"
                  onClick={() => setProof(a)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 text-[11px] font-semibold text-ink-soft hover:border-brand hover:text-brand"
                  title={tr("Open full size and pin feedback on the image")}
                >
                  {tr("Review")}{openPins(a) > 0 && <span className="rounded-full bg-brand px-1.5 text-[10px] text-white">{openPins(a)}</span>}
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => confirm(tr("Remove {name}?", { name: a.name })) && s.removeAttachment(card.id, a.id)}
                  className="rounded p-1 text-faint opacity-0 group-hover:opacity-100 hover:bg-sunken hover:text-urgent focus:opacity-100"
                  aria-label={tr("Remove {name}", { name: a.name })}
                >
                  <Icon name="x" size={15} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {proof && <ProofViewer card={card} attachment={proof} onClose={() => setProof(null)} />}
    </section>
  );
}
