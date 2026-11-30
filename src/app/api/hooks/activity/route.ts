import { NextResponse } from "next/server";
import { admin, APP_URL } from "@/lib/email";

/**
 * Called by the database for each new activity entry (only when Slack is connected).
 * Posts the events a team channel cares about to Slack; routine edits are skipped.
 */
const WORTH_POSTING = [/^created project/, /^raised a request/, /^approved /, /^asked for changes/, /^imported /, /^moved .* to (Done|Client Approval)/i];

export async function POST(req: Request) {
  const secret = process.env.EMAIL_HOOK_SECRET;
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });

  const db = admin();
  const { data: a } = await db.from("activity").select("id,text,user_id,board_id,created_at").eq("id", id).maybeSingle();
  if (!a || !WORTH_POSTING.some((r) => r.test(a.text))) return NextResponse.json({ skipped: "not posted" });
  if (Date.now() - new Date(a.created_at).getTime() > 10 * 60 * 1000) return NextResponse.json({ skipped: "stale" });

  const { data: hook } = await db.rpc("get_integration", { p_key: "slack_webhook" });
  if (!hook) return NextResponse.json({ skipped: "slack not connected" });

  const [{ data: who }, { data: board }] = await Promise.all([
    a.user_id ? db.from("profiles").select("name").eq("id", a.user_id).maybeSingle() : Promise.resolve({ data: null }),
    a.board_id ? db.from("boards").select("name").eq("id", a.board_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const link = a.board_id ? `${APP_URL}/boards/${a.board_id}` : APP_URL;
  const text = `*${who?.name ?? "Someone"}* ${a.text}${board ? ` in <${link}|${board.name}>` : ""}`;

  const res = await fetch(String(hook), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
  if (!res.ok) {
    console.error("[hooks/activity] slack", res.status, await res.text());
    return NextResponse.json({ error: "slack failed" }, { status: 502 });
  }
  return NextResponse.json({ posted: true });
}
