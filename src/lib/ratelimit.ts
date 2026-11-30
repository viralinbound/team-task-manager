import "server-only";

/**
 * Small in-memory rate limiter (per server instance). It stops one key, person or link from
 * hammering the API, AI or calendar routes. Each Vercel instance counts on its own, so the real
 * ceiling is a little higher than `limit`; that's fine for abuse protection.
 */
const hits = new Map<string, number[]>();

export function rateLimited(key: string, limit: number, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k); // keep memory bounded
  return false;
}

export const TOO_MANY = "Too many requests. Please wait a minute and try again.";
