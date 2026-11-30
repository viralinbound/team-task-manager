import { NextResponse } from "next/server";
import { admin, APP_URL } from "@/lib/email";
import { rateLimited, TOO_MANY } from "@/lib/ratelimit";

/**
 * Personal calendar feed (iCalendar). Subscribe to it from Google Calendar ("Other calendars → From URL"),
 * Outlook or Apple Calendar to see your open tasks and subtasks on their due dates.
 * The secret token in the URL is the only key; resetting it in Settings breaks the old link.
 */
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: string) => d.replace(/-/g, "");
const nextDay = (d: string) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10).replace(/-/g, "");
};
/** Lines longer than 75 octets must be folded (RFC 5545). */
const fold = (line: string) => {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = ` ${rest.slice(74)}`;
  }
  out.push(rest);
  return out.join("\r\n");
};

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (rateLimited(`cal:${ip}`, 60)) return new NextResponse(TOO_MANY, { status: 429, headers: { "Retry-After": "60" } });
  const { token: raw } = await params;
  const token = raw.replace(/\.ics$/i, "");
  if (!/^[0-9a-f-]{36}$/i.test(token)) return new NextResponse("Not found", { status: 404 });

  let db;
  try {
    db = admin();
  } catch {
    return new NextResponse("Calendar feeds aren't set up on this server.", { status: 503 });
  }
  const { data: priv } = await db.from("user_private").select("user_id").eq("calendar_token", token).maybeSingle();
  if (!priv) return new NextResponse("Not found", { status: 404 });
  const { data: me } = await db.from("profiles").select("id,name,role").eq("id", priv.user_id).maybeSingle();
  if (!me || !["admin", "member"].includes(me.role)) return new NextResponse("Not found", { status: 404 });

  const [{ data: cards }, { data: lists }, { data: boards }] = await Promise.all([
    db.from("cards").select("id,board_id,list_id,title,description,due,assignee_ids,checklist,archived").eq("archived", false),
    db.from("lists").select("id,kind"),
    db.from("boards").select("id,name,status"),
  ]);
  const done = new Set((lists ?? []).filter((l) => l.kind === "done").map((l) => l.id));
  const boardName = new Map((boards ?? []).map((b) => [b.id, b.name as string]));
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

  const events: string[] = [];
  const add = (uid: string, day: string, summary: string, description: string, url: string) =>
    events.push(
      ["BEGIN:VEVENT", `UID:${uid}@workboard`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(day)}`, `DTEND;VALUE=DATE:${nextDay(day)}`, `SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(description)}`, `URL:${url}`, "TRANSP:TRANSPARENT", "END:VEVENT"]
        .map(fold)
        .join("\r\n"),
    );

  for (const c of cards ?? []) {
    if (done.has(c.list_id)) continue;
    const project = boardName.get(c.board_id) ?? "";
    const url = `${APP_URL}/boards/${c.board_id}?card=${c.id}`;
    if (c.due && (c.assignee_ids as string[]).includes(me.id)) add(`task-${c.id}`, c.due, c.title, `${project}\n${url}`, url);
    for (const s of (c.checklist as { id: string; text: string; done: boolean; assigneeId?: string; due?: string }[]) ?? []) {
      if (!s.done && s.due && s.assigneeId === me.id) add(`sub-${c.id}-${s.id}`, s.due, `${s.text} (${c.title})`, `${project}\n${url}`, url);
    }
  }

  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Workboard//Tasks//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", fold(`X-WR-CALNAME:${esc(`Workboard – ${me.name}`)}`), "X-PUBLISHED-TTL:PT1H", ...events, "END:VCALENDAR"].join("\r\n");
  return new NextResponse(body, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" } });
}
