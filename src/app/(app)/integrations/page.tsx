"use client";

import { useEffect, useState } from "react";
import { useHelpers, useStore } from "@/lib/store";
import { supabase } from "@/lib/supabase/client";
import { cn, timeAgo } from "@/lib/format";
import { Button, Icon, inputCls, PageHeader, Panel } from "@/components/ui";
import { tr } from "@/lib/i18n";

type Status = { email: boolean; whatsapp: boolean; ai: boolean; calendar: boolean; api: boolean };

/** Admin page: what's connected, Slack, and API keys. */
export default function IntegrationsPage() {
  const s = useStore();
  const { userById } = useHelpers();
  const [status, setStatus] = useState<Status | null>(null);
  const [slack, setSlack] = useState<boolean | null>(null);
  const [slackUrl, setSlackUrl] = useState("");
  const [slackMsg, setSlackMsg] = useState("");
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState("");

  useEffect(() => {
    fetch("/api/integrations/status")
      .then((r) => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => setStatus(null));
    if (s.live)
      supabase()
        .rpc("integration_status")
        .then(({ data }) => setSlack(!!(data as { slack?: boolean } | null)?.slack));
  }, [s.live]);

  const saveSlack = async (value: string) => {
    setSlackMsg("");
    if (!s.live) return setSlackMsg(tr("Connect a database first: Slack needs the live app."));
    const { error } = await supabase().rpc("set_integration", { p_key: "slack_webhook", p_value: value });
    if (error) return setSlackMsg(error.message);
    setSlack(!!value);
    setSlackUrl("");
    setSlackMsg(value ? tr("Slack connected. New projects, client requests and approvals will be posted there.") : tr("Slack disconnected."));
  };

  const Row = ({ name, on, how }: { name: string; on: boolean | undefined; how: string }) => (
    <li className="flex items-start gap-3 px-5 py-3">
      <span className={cn("mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase", on ? "bg-ok-soft text-ok" : "bg-sunken text-muted")}>{on === undefined ? "…" : on ? tr("On") : tr("Off")}</span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{name}</span>
        {!on && <span className="block text-xs text-muted">{how}</span>}
      </span>
    </li>
  );

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow={tr("Admin")} title={tr("Integrations")} sub={tr("Connect Workboard to email, WhatsApp, AI, Slack and other tools.")} />
      <div className="space-y-6">
        <Panel title={tr("Status")}>
          <ul className="divide-y divide-line">
            <Row name={tr("Email alerts and daily digest")} on={status?.email} how={tr("Add {a}, {b} and {c} in Vercel → Settings → Environment Variables.", { a: "RESEND_API_KEY", b: "EMAIL_FROM", c: "APP_URL" })} />
            <Row name={tr("WhatsApp alerts")} on={status?.whatsapp} how={tr("Add {a}, {b} and an approved {c} (WhatsApp Business / Meta).", { a: "WHATSAPP_TOKEN", b: "WHATSAPP_PHONE_NUMBER_ID", c: "WHATSAPP_TEMPLATE" })} />
            <Row name={tr("AI quick-add and risk check")} on={status?.ai} how={tr("Add {key} (console.anthropic.com → API Keys).", { key: "ANTHROPIC_API_KEY" })} />
            <Row name={tr("Calendar feeds and public API")} on={status?.calendar} how={tr("Needs {key} on the server.", { key: "SUPABASE_SERVICE_ROLE_KEY" })} />
            <Row name="Slack" on={slack ?? undefined} how={tr("Paste a Slack incoming-webhook link below.")} />
          </ul>
        </Panel>

        <Panel title={tr("Slack")}>
          <div className="space-y-3 p-5">
            <p className="text-sm text-muted">
              {tr("Post new projects, client requests, approvals and finished work to a Slack channel. In Slack: {path}, pick a channel, then paste the webhook link here.")
                .split("{path}")
                .map((part, i) => (i ? [<b key={i}>Apps → Incoming Webhooks → Add to Slack</b>, part] : part))}
            </p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^https:\/\/hooks\.slack\.com\/services\//.test(slackUrl.trim())) return setSlackMsg(tr("That isn't a Slack webhook link (it starts with {url}).", { url: "https://hooks.slack.com/services/" }));
                saveSlack(slackUrl.trim());
              }}
            >
              <input value={slackUrl} onChange={(e) => setSlackUrl(e.target.value)} placeholder="https://hooks.slack.com/services/…" className={inputCls} aria-label={tr("Slack webhook link")} />
              <Button type="submit" variant="outline">
                {slack ? tr("Replace") : tr("Connect")}
              </Button>
              {slack && (
                <Button type="button" variant="ghost" onClick={() => confirm(tr("Disconnect Slack?")) && saveSlack("")}>
                  {tr("Disconnect")}
                </Button>
              )}
            </form>
            {slackMsg && <p className="text-xs text-muted">{slackMsg}</p>}
          </div>
        </Panel>

        <Panel title={tr("API keys")}>
          <div className="space-y-4 p-5">
            <p className="text-sm text-muted">
              {tr("Let other tools (Zapier, Make, your website forms, scripts) read projects and create tasks. A key can see and add tasks in {every} project, so give it only to tools you trust, and revoke it when you stop using them.")
                .split("{every}")
                .map((part, i) => (i ? [<b key={i}>{tr("every")}</b>, part] : part))}
            </p>
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                setNewKey(await s.createApiKey(keyName || "API key"));
                setKeyName("");
              }}
            >
              <input value={keyName} onChange={(e) => setKeyName(e.target.value)} placeholder={tr("What is it for? e.g. Website contact form")} className={inputCls} aria-label={tr("Key name")} />
              <Button type="submit">{tr("Create key")}</Button>
            </form>
            {newKey && (
              <div className="rounded-xl border border-high/40 bg-high-soft/60 p-4">
                <p className="text-sm font-semibold">{tr("Copy this key now. It won't be shown again.")}</p>
                <div className="mt-2 flex gap-2">
                  <input readOnly value={newKey} onFocus={(e) => e.target.select()} className={`${inputCls} font-mono text-xs`} aria-label={tr("New API key")} />
                  <Button variant="outline" onClick={() => navigator.clipboard.writeText(newKey).catch(() => {})}>
                    {tr("Copy")}
                  </Button>
                </div>
              </div>
            )}
            <ul className="divide-y divide-line rounded-xl border border-line">
              {s.apiKeys.length === 0 && <li className="px-4 py-4 text-sm text-muted">{tr("No keys yet.")}</li>}
              {s.apiKeys.map((k) => (
                <li key={k.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", k.revoked && "opacity-50")}>
                  <Icon name="lock" size={16} className="text-faint" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{k.name}</span>
                    <span className="block text-xs text-muted">
                      <span className="font-mono">{k.prefix}…</span> · {tr("created {when} by {name}", { when: timeAgo(k.at), name: userById(k.createdBy)?.name.split(" ")[0] ?? tr("someone") })} · {k.lastUsedAt ? tr("last used {when}", { when: timeAgo(k.lastUsedAt) }) : tr("never used")}
                    </span>
                  </span>
                  {k.revoked ? (
                    <span className="text-xs font-semibold text-muted">{tr("Revoked")}</span>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => confirm(tr("Revoke “{name}”? Tools using it stop working immediately.", { name: k.name })) && s.revokeApiKey(k.id)}>
                      {tr("Revoke")}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            <details className="text-xs text-muted">
              <summary className="cursor-pointer font-semibold text-ink-soft">{tr("How to use the API")}</summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-sunken p-3 text-[11px] leading-relaxed">{`# List projects (and their column ids)
curl -H "Authorization: Bearer wb_…" ${typeof window !== "undefined" ? window.location.origin : ""}/api/v1/projects

# List open tasks in a project
curl -H "Authorization: Bearer wb_…" "${typeof window !== "undefined" ? window.location.origin : ""}/api/v1/tasks?project=<project id>&open=true"

# Create a task
curl -X POST -H "Authorization: Bearer wb_…" -H "Content-Type: application/json" \\
  -d '{"project":"<project id>","title":"Call back new lead","due":"2026-12-05","priority":"high","assignee_emails":["dev@agency.com"]}' \\
  ${typeof window !== "undefined" ? window.location.origin : ""}/api/v1/tasks`}</pre>
            </details>
          </div>
        </Panel>
      </div>
    </div>
  );
}
