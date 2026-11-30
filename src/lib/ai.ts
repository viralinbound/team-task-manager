import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { rateLimited, TOO_MANY } from "./ratelimit";

/** Returns an error message unless the caller is a signed-in team member (admin/member). Demo mode (no database) allows local use. */
export async function staffOnly(adminOnly = false): Promise<string | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const store = await cookies();
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list: { name: string; value: string; options: CookieOptions }[]) => list.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) return "Please sign in again.";
  if (rateLimited(`ai:${user.id}`, 20)) return TOO_MANY; // AI calls cost money: 20 a minute per person
  const { data } = await sb.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const ok = adminOnly ? data?.role === "admin" : !!data && ["admin", "member"].includes(data.role);
  if (!ok) return adminOnly ? "Only admins can use this." : "Only team members can use this.";
  return null;
}

export const NO_KEY = "AI isn't switched on yet: an admin needs to add an ANTHROPIC_API_KEY to the server settings.";
