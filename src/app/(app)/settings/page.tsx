"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Avatar, Button, Field, Icon, inputCls, PageHeader, Panel } from "@/components/ui";

const NOTIFS = [
  ["assigned", "A task is assigned to me"],
  ["mention", "Someone @mentions me"],
  ["comment", "Comments on my tasks"],
  ["due", "Due tomorrow and overdue reminders"],
  ["approval", "Client approvals and change requests"],
  ["digest", "Daily email digest at 9:00 am"],
] as const;

export default function SettingsPage() {
  const s = useStore();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [name, setName] = useState(s.me.name);
  const [title, setTitle] = useState(s.me.title);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const [prefs, setPrefs] = useState<Record<string, { app: boolean; email: boolean }>>(() => Object.fromEntries(NOTIFS.map(([k]) => [k, { app: k !== "digest", email: ["assigned", "approval", "digest"].includes(k) }])));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Settings" sub={s.live ? "Your name, job title and photo." : "Your profile, password and notification choices."} />
      <div className="space-y-6">
        <Panel title="Profile">
          <form
            className="grid gap-4 p-5 sm:grid-cols-[auto_1fr]"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              s.updateMe({ name: name.trim(), title: title.trim() });
              setSaved(true);
              setTimeout(() => setSaved(false), 2000);
            }}
          >
            <div className="flex flex-col items-center gap-2">
              <Avatar user={s.me} size={72} />
              <button type="button" onClick={() => photoInput.current?.click()} disabled={photoBusy} className="text-xs font-semibold text-brand hover:underline disabled:opacity-50">
                {photoBusy ? "Uploading…" : "Change photo"}
              </button>
              <input
                ref={photoInput}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  if (f.size > 3 * 1024 * 1024) return setPhotoError("Photo must be under 3 MB.");
                  setPhotoBusy(true);
                  setPhotoError(null);
                  try {
                    s.updateMe({ photo: await s.uploadPhoto(f) });
                  } catch (err) {
                    setPhotoError(err instanceof Error ? err.message : String(err));
                  } finally {
                    setPhotoBusy(false);
                  }
                }}
              />
              {photoError && <span className="max-w-[9rem] text-center text-[11px] text-urgent">{photoError}</span>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name">
                <input value={name} onChange={(e) => setName(e.target.value)} required className={inputCls} />
              </Field>
              <Field label="Job title">
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Email">
                  <input defaultValue={s.me.email} disabled className={`${inputCls} bg-canvas text-muted`} />
                </Field>
              </div>
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit">Save changes</Button>
                {saved && (
                  <span className="flex items-center gap-1 text-sm font-medium text-ok">
                    <Icon name="check" size={16} /> Saved
                  </span>
                )}
              </div>
            </div>
          </form>
        </Panel>

        {s.me.role !== "client" && <CalendarAndWhatsApp />}

        {s.live && (
          <Panel title="Email">
            <div className="divide-y divide-line">
              {(
                [
                  ["emailAlerts", "Instant emails", "When a task is assigned to you, someone @mentions you, a client approves or asks for changes, or a client raises a request."],
                  ["emailDigest", "Daily digest at 9:00 am", "Your overdue tasks, today's tasks, the rest of the week, and team tasks to claim. Skipped on days with nothing for you."],
                ] as const
              ).map(([key, label, hint]) => (
                <label key={key} className="flex cursor-pointer items-start gap-3 px-5 py-4">
                  <input type="checkbox" checked={s.me[key] !== false} onChange={(e) => s.updateMe({ [key]: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
                  <span>
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </Panel>
        )}

        {!s.live && (
        <>
        <Panel title="Notifications">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 font-semibold">When</th>
                  <th className="px-3 py-2.5 text-center font-semibold">In app</th>
                  <th className="px-5 py-2.5 text-center font-semibold">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {NOTIFS.map(([k, l]) => (
                  <tr key={k}>
                    <td className="px-5 py-3">{l}</td>
                    {(["app", "email"] as const).map((ch) => (
                      <td key={ch} className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={prefs[k][ch]}
                          onChange={(e) => setPrefs((p) => ({ ...p, [k]: { ...p[k], [ch]: e.target.checked } }))}
                          className="h-4 w-4 accent-[var(--color-brand)]"
                          aria-label={`${l} by ${ch}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-5 py-3 text-xs text-muted">WhatsApp alerts arrive in version 2.</p>
        </Panel>

        <Panel title="Password">
          <form className="grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
            <Field label="Current password">
              <input type="password" className={inputCls} />
            </Field>
            <Field label="New password" hint="At least 8 characters">
              <input type="password" className={inputCls} />
            </Field>
            <div>
              <Button variant="outline" type="submit">
                Update password
              </Button>
            </div>
          </form>
        </Panel>
        </>
        )}

        <Button variant="ghost" onClick={() => (s.live ? s.signOut() : router.push("/login"))} className="text-urgent">
          <Icon name="logout" size={16} /> Sign out
        </Button>
      </div>
    </div>
  );
}

/** Personal calendar feed and WhatsApp alerts (private to this person). */
function CalendarAndWhatsApp() {
  const s = useStore();
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState(s.myPrivate?.phone ?? "");
  const [phoneError, setPhoneError] = useState("");
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const feed = s.myPrivate ? `${origin}/api/calendar/${s.myPrivate.calendarToken}.ics` : "";

  return (
    <>
      <Panel title="Calendar feed">
        <div className="space-y-3 p-5">
          <p className="text-sm text-muted">See your tasks and subtasks on their due dates in Google Calendar, Outlook or Apple Calendar. In Google Calendar: <b>Other calendars → + → From URL</b>, then paste the link. Calendars refresh it every few hours.</p>
          {!s.myPrivate ? (
            <Button variant="outline" onClick={() => s.setPrivate({})}>
              <Icon name="calendar" size={16} /> Create my calendar link
            </Button>
          ) : (
            <>
              <div className="flex gap-2">
                <input readOnly value={feed} onFocus={(e) => e.target.select()} className={`${inputCls} font-mono text-xs`} aria-label="Calendar link" />
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(feed);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    } catch {}
                  }}
                >
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
              <p className="text-xs text-muted">
                Keep this link private: anyone with it can see your task titles.{" "}
                <button onClick={() => confirm("Make a new link? The old one stops working and you'll need to add the new one to your calendar.") && s.resetCalendarLink()} className="font-semibold text-brand hover:underline">
                  Make a new link
                </button>
              </p>
            </>
          )}
        </div>
      </Panel>

      <Panel title="WhatsApp alerts">
        <form
          className="space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = phone.replace(/[\s-]/g, "");
            if (clean && !/^\+[1-9]\d{7,14}$/.test(clean)) {
              setPhoneError("Use the full number with country code, e.g. +91 98100 11223");
              return;
            }
            setPhoneError("");
            s.setPrivate({ phone: clean || undefined, whatsappAlerts: !!clean && (s.myPrivate?.whatsappAlerts ?? true) });
          }}
        >
          <p className="text-sm text-muted">Get the same instant alerts as email (new task, mention, approval, client request) on WhatsApp. Your number is only visible to you.</p>
          <div className="flex gap-2">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98100 11223" inputMode="tel" className={inputCls} aria-label="WhatsApp number" />
            <Button type="submit" variant="outline">
              Save
            </Button>
          </div>
          {phoneError && <p className="text-xs text-urgent">{phoneError}</p>}
          {s.myPrivate?.phone && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.myPrivate.whatsappAlerts} onChange={(e) => s.setPrivate({ whatsappAlerts: e.target.checked })} className="h-4 w-4 accent-[var(--color-brand)]" />
              Send me WhatsApp alerts at {s.myPrivate.phone}
            </label>
          )}
          <p className="text-[11px] text-faint">Alerts start once your admin connects the WhatsApp Business account.</p>
        </form>
      </Panel>
    </>
  );
}
