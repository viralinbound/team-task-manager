"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { Avatar, Button, Field, Icon, inputCls, PageHeader, Panel } from "@/components/ui";
import { LANGS, tr, useLang } from "@/lib/i18n";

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
      <PageHeader title={tr("Settings")} sub={s.live ? tr("Your name, job title and photo.") : tr("Your profile, password and notification choices.")} />
      <div className="space-y-6">
        <LanguagePanel />

        <Panel title={tr("Profile")}>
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
                {photoBusy ? tr("Uploading…") : tr("Change photo")}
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
                  if (f.size > 3 * 1024 * 1024) return setPhotoError(tr("Photo must be under 3 MB."));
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
              <Field label={tr("Full name")}>
                <input value={name} onChange={(e) => setName(e.target.value)} required className={inputCls} />
              </Field>
              <Field label={tr("Job title")}>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
              </Field>
              <div className="sm:col-span-2">
                <Field label={tr("Email")}>
                  <input defaultValue={s.me.email} disabled className={`${inputCls} bg-canvas text-muted`} />
                </Field>
              </div>
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit">{tr("Save changes")}</Button>
                {saved && (
                  <span className="flex items-center gap-1 text-sm font-medium text-ok">
                    <Icon name="check" size={16} /> {tr("Saved")}
                  </span>
                )}
              </div>
            </div>
          </form>
        </Panel>

        {s.me.role !== "client" && <CalendarAndWhatsApp />}

        {s.live && (
          <Panel title={tr("Email")}>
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
                    <span className="block text-sm font-semibold">{tr(label)}</span>
                    <span className="block text-xs text-muted">{tr(hint)}</span>
                  </span>
                </label>
              ))}
            </div>
          </Panel>
        )}

        {!s.live && (
        <>
        <Panel title={tr("Notifications")}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] tracking-wide text-faint uppercase">
                  <th className="px-5 py-2.5 font-semibold">{tr("When")}</th>
                  <th className="px-3 py-2.5 text-center font-semibold">{tr("In app")}</th>
                  <th className="px-5 py-2.5 text-center font-semibold">{tr("Email")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {NOTIFS.map(([k, l]) => (
                  <tr key={k}>
                    <td className="px-5 py-3">{tr(l)}</td>
                    {(["app", "email"] as const).map((ch) => (
                      <td key={ch} className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={prefs[k][ch]}
                          onChange={(e) => setPrefs((p) => ({ ...p, [k]: { ...p[k], [ch]: e.target.checked } }))}
                          className="h-4 w-4 accent-[var(--color-brand)]"
                          aria-label={tr(ch === "app" ? "{what}, in app" : "{what}, by email", { what: tr(l) })}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-5 py-3 text-xs text-muted">{tr("WhatsApp alerts arrive in version 2.")}</p>
        </Panel>

        <Panel title={tr("Password")}>
          <form className="grid gap-4 p-5 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
            <Field label={tr("Current password")}>
              <input type="password" className={inputCls} />
            </Field>
            <Field label={tr("New password")} hint={tr("At least 8 characters")}>
              <input type="password" className={inputCls} />
            </Field>
            <div>
              <Button variant="outline" type="submit">
                {tr("Update password")}
              </Button>
            </div>
          </form>
        </Panel>
        </>
        )}

        <Button variant="ghost" onClick={() => (s.live ? s.signOut() : router.push("/login"))} className="text-urgent">
          <Icon name="logout" size={16} /> {tr("Sign out")}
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
      <Panel title={tr("Calendar feed")}>
        <div className="space-y-3 p-5">
          <p className="text-sm text-muted">
            {(() => {
              const [before, after] = tr("See your tasks and subtasks on their due dates in Google Calendar, Outlook or Apple Calendar. In Google Calendar: {steps}, then paste the link. Calendars refresh it every few hours.").split("{steps}");
              return (
                <>
                  {before}
                  <b>{tr("Other calendars → + → From URL")}</b>
                  {after}
                </>
              );
            })()}
          </p>
          {!s.myPrivate ? (
            <Button variant="outline" onClick={() => s.setPrivate({})}>
              <Icon name="calendar" size={16} /> {tr("Create my calendar link")}
            </Button>
          ) : (
            <>
              <div className="flex gap-2">
                <input readOnly value={feed} onFocus={(e) => e.target.select()} className={`${inputCls} font-mono text-xs`} aria-label={tr("Calendar link")} />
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
                  {copied ? tr("Copied") : tr("Copy")}
                </Button>
              </div>
              <p className="text-xs text-muted">
                {tr("Keep this link private: anyone with it can see your task titles.")}{" "}
                <button onClick={() => confirm(tr("Make a new link? The old one stops working and you'll need to add the new one to your calendar.")) && s.resetCalendarLink()} className="font-semibold text-brand hover:underline">
                  {tr("Make a new link")}
                </button>
              </p>
            </>
          )}
        </div>
      </Panel>

      <Panel title={tr("WhatsApp alerts")}>
        <form
          className="space-y-3 p-5"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = phone.replace(/[\s-]/g, "");
            if (clean && !/^\+[1-9]\d{7,14}$/.test(clean)) {
              setPhoneError(tr("Use the full number with country code, e.g. +91 98100 11223"));
              return;
            }
            setPhoneError("");
            s.setPrivate({ phone: clean || undefined, whatsappAlerts: !!clean && (s.myPrivate?.whatsappAlerts ?? true) });
          }}
        >
          <p className="text-sm text-muted">{tr("Get the same instant alerts as email (new task, mention, approval, client request) on WhatsApp. Your number is only visible to you.")}</p>
          <div className="flex gap-2">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98100 11223" inputMode="tel" className={inputCls} aria-label={tr("WhatsApp number")} />
            <Button type="submit" variant="outline">
              {tr("Save")}
            </Button>
          </div>
          {phoneError && <p className="text-xs text-urgent">{phoneError}</p>}
          {s.myPrivate?.phone && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={s.myPrivate.whatsappAlerts} onChange={(e) => s.setPrivate({ whatsappAlerts: e.target.checked })} className="h-4 w-4 accent-[var(--color-brand)]" />
              {tr("Send me WhatsApp alerts at {phone}", { phone: s.myPrivate.phone })}
            </label>
          )}
          <p className="text-[11px] text-faint">{tr("Alerts start once your admin connects the WhatsApp Business account.")}</p>
        </form>
      </Panel>
    </>
  );
}

/** Interface language (saved on this device). */
function LanguagePanel() {
  const { lang, setLang } = useLang();
  return (
    <Panel title={tr("Language")}>
      <div className="space-y-3 p-5">
        <p className="text-sm text-muted">{tr("Choose the language for menus and buttons. Task names and comments stay as people wrote them.")}</p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" role="radiogroup" aria-label={tr("Language")}>
          {LANGS.map((l) => (
            <button
              key={l.code}
              role="radio"
              aria-checked={lang === l.code}
              onClick={() => setLang(l.code)}
              className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left ${lang === l.code ? "border-ink bg-ink text-white" : "border-line text-ink-soft hover:border-line-strong hover:bg-sunken"}`}
            >
              <span className="text-sm font-semibold">{l.name}</span>
              <span className={`text-[11px] ${lang === l.code ? "text-white/70" : "text-faint"}`}>{l.english}</span>
            </button>
          ))}
        </div>
      </div>
    </Panel>
  );
}
