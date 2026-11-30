import "server-only";
import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { admin } from "./email";
import { rateLimited, TOO_MANY } from "./ratelimit";

/**
 * Public API authentication: `Authorization: Bearer wb_...`.
 * Keys are created by admins in Integrations; only their SHA-256 hash is stored.
 * A key acts for the whole workspace, so share it only with tools you trust.
 */
export async function apiAuth(req: Request): Promise<{ db: ReturnType<typeof admin>; keyId: string; createdBy: string | null } | NextResponse> {
  const header = req.headers.get("authorization") ?? "";
  const key = header.match(/^Bearer\s+(wb_[0-9a-f]{48})$/)?.[1];
  if (!key) return NextResponse.json({ error: "Missing or malformed API key. Send: Authorization: Bearer wb_..." }, { status: 401 });
  let db;
  try {
    db = admin();
  } catch {
    return NextResponse.json({ error: "The API isn't set up on this server." }, { status: 503 });
  }
  const hash = createHash("sha256").update(key).digest("hex");
  if (rateLimited(`api:${hash}`, 120)) return NextResponse.json({ error: TOO_MANY }, { status: 429, headers: { "Retry-After": "60" } });
  const { data } = await db.from("api_keys").select("id,revoked,created_by").eq("key_hash", hash).maybeSingle();
  if (!data || data.revoked) return NextResponse.json({ error: "Invalid or revoked API key." }, { status: 401 });
  await db.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return { db, keyId: data.id, createdBy: data.created_by };
}

export const isUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);
