"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import type { Client } from "@/lib/types";
import { cn } from "@/lib/format";
import { Button, Field, Icon, inputCls, Modal } from "./ui";
import { tr } from "@/lib/i18n";

const COLORS = ["#6d5bd0", "#2b7a9a", "#8a5a3b", "#b4537a", "#1f6f5c", "#3f6db3", "#b7791f", "#c2410c"];

/** Edit a client's details; admins can also delete the client. */
export function ClientEdit({ client, onClose }: { client: Client; onClose: () => void }) {
  const s = useStore();
  const router = useRouter();
  const [f, setF] = useState({ name: client.name, industry: client.industry, contact: client.contact, email: client.email, phone: client.phone, status: client.status, color: client.color });
  const [sure, setSure] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const projects = s.boards.filter((b) => b.clientId === client.id).length;
  const logins = s.users.filter((u) => u.clientId === client.id).length;

  return (
    <Modal open onClose={onClose} label={tr("Edit client")} width="max-w-lg">
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!f.name.trim()) return;
          s.updateClient(client.id, {
            name: f.name.trim().slice(0, 200),
            industry: f.industry.trim().slice(0, 100),
            contact: f.contact.trim().slice(0, 200),
            email: f.email.trim().slice(0, 320),
            phone: f.phone.trim().slice(0, 40),
            status: f.status as Client["status"],
            color: f.color,
          });
          onClose();
        }}
      >
        <h2 className="font-display text-2xl font-semibold">{tr("Edit client")}</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Company name">
              <input autoFocus value={f.name} maxLength={200} onChange={set("name")} className={inputCls} />
            </Field>
          </div>
          <Field label="Industry">
            <input value={f.industry} maxLength={100} onChange={set("industry")} className={inputCls} />
          </Field>
          <Field label="Contact person">
            <input value={f.contact} maxLength={200} onChange={set("contact")} className={inputCls} />
          </Field>
          <Field label="Email">
            <input type="email" value={f.email} maxLength={320} onChange={set("email")} className={inputCls} />
          </Field>
          <Field label="Phone">
            <input value={f.phone} maxLength={40} onChange={set("phone")} className={inputCls} />
          </Field>
          <Field label="Status">
            <select value={f.status} onChange={set("status")} className={inputCls}>
              <option value="active">{tr("Active")}</option>
              <option value="paused">{tr("Paused")}</option>
              <option value="completed">{tr("Completed")}</option>
            </select>
          </Field>
          <Field label="Colour">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setF({ ...f, color: c })} className={cn("h-6 w-6 rounded-full", f.color === c && "ring-2 ring-ink ring-offset-2")} style={{ background: c }} aria-label={c} />
              ))}
            </div>
          </Field>
        </div>
        <div className="mt-7 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button type="submit" disabled={!f.name.trim()}>
            {tr("Save changes")}
          </Button>
        </div>

        <div className="mt-8 rounded-xl border border-urgent/30 bg-urgent-soft/40 p-4">
          <p className="text-sm font-semibold text-urgent">{tr("Delete this client")}</p>
          <p className="mt-1 text-xs text-ink-soft">{tr("Their {p} projects stay but become internal. Their {l} portal logins lose access. Their requests are deleted.", { p: projects, l: logins })}</p>
          {sure ? (
            <div className="mt-3 flex gap-2">
              <Button
                type="button"
                variant="danger"
                onClick={() => {
                  s.deleteClient(client.id);
                  onClose();
                  router.push("/clients");
                }}
              >
                <Icon name="trash" size={16} /> {tr("Yes, delete {name}", { name: client.name })}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setSure(false)}>
                {tr("Cancel")}
              </Button>
            </div>
          ) : (
            <Button type="button" variant="outline" className="mt-3 text-urgent" onClick={() => setSure(true)}>
              <Icon name="trash" size={16} /> {tr("Delete client")}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
