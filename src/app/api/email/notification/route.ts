import { NextResponse } from "next/server";
import { admin, APP_URL, emailReady, layout, sendEmail } from "@/lib/email";
import { sendWhatsApp, whatsappReady } from "@/lib/whatsapp";

/**
 * Called by the database (pg_net trigger) when an important notification is created.
 * Sends it by email and/or WhatsApp, depending on what's set up and what each person chose.
 * Looks the notification up itself, so the request body can't be used to send arbitrary messages.
 */
const SUBJECT: Record<string, string> = {
  assigned: "New task for you",
  mention: "You were mentioned",
  approval: "Approval update",
  request: "New client request",
};

export async function POST(req: Request) {
  const secret = process.env.EMAIL_HOOK_SECRET;
  if (!secret || req.headers.get("x-hook-secret") !== secret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!emailReady() && !whatsappReady()) return NextResponse.json({ skipped: "email and WhatsApp not configured" });

  const { id } = (await req.json().catch(() => ({}))) as { id?: string };
  if (!id) return NextResponse.json({ error: "missing id" }, { status: 400 });

  const db = admin();
  const { data: n } = await db.from("notifications").select("id,user_id,text,href,kind,created_at").eq("id", id).maybeSingle();
  if (!n || !SUBJECT[n.kind]) return NextResponse.json({ skipped: "not sendable" });
  // Only fresh ones: protects against replays of an old id.
  if (Date.now() - new Date(n.created_at).getTime() > 10 * 60 * 1000) return NextResponse.json({ skipped: "stale" });

  const { data: p } = await db.from("profiles").select("email,name,role,email_alerts").eq("id", n.user_id).maybeSingle();
  if (!p || p.role === "viewer") return NextResponse.json({ skipped: "no access" });

  const href = `${APP_URL}${n.href.startsWith("/") && !n.href.startsWith("//") ? n.href : "/"}`;
  const sent: string[] = [];
  const failed: string[] = [];

  if (emailReady() && p.email && p.email_alerts) {
    try {
      await sendEmail(
        p.email,
        `${SUBJECT[n.kind]}: ${n.text.replace(/^.*?“|”.*$/g, "").slice(0, 70) || "Workboard"}`,
        layout({ heading: SUBJECT[n.kind], intro: n.text, cta: { label: "Open in Workboard", href } }),
        `${n.text}\n\nOpen: ${href}\n\nTurn these emails off in Workboard → Settings.`,
      );
      sent.push("email");
    } catch (e) {
      console.error("[notify:email]", e);
      failed.push("email");
    }
  }

  if (whatsappReady()) {
    const { data: priv } = await db.from("user_private").select("phone,whatsapp_alerts").eq("user_id", n.user_id).maybeSingle();
    if (priv?.whatsapp_alerts && priv.phone) {
      try {
        await sendWhatsApp(priv.phone, n.text, href);
        sent.push("whatsapp");
      } catch (e) {
        console.error("[notify:whatsapp]", e);
        failed.push("whatsapp");
      }
    }
  }

  if (failed.length && !sent.length) return NextResponse.json({ error: `send failed: ${failed.join(", ")}` }, { status: 502 });
  return NextResponse.json({ sent, failed });
}
