import { NextResponse } from "next/server";
import { staffOnly } from "@/lib/ai";
import { emailReady } from "@/lib/email";
import { whatsappReady } from "@/lib/whatsapp";

/** Which server-side services are configured (admins). Reports yes/no only, never the keys. */
export const dynamic = "force-dynamic";

export async function GET() {
  const denied = await staffOnly(true);
  if (denied) return NextResponse.json({ error: denied }, { status: 401 });
  return NextResponse.json({
    email: emailReady(),
    whatsapp: whatsappReady(),
    ai: Boolean(process.env.ANTHROPIC_API_KEY),
    calendar: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
    api: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  });
}
