import { createHash } from "crypto";
import { getPool } from "@/lib/db";
import { checkSlidingRateLimit } from "@/lib/rate-limit";

/**
 * Attempt counter stored in PostgreSQL, so every server instance shares it.
 * Keys are hashed: the table holds no e-mail or IP address in clear.
 */
function hashKey(key: string): string {
  return createHash("sha256").update(`ankora-throttle:${key}`).digest("hex");
}

/** Counts one attempt and tells whether the limit is now exceeded. */
export async function isThrottled(key: string, max: number, windowMs: number): Promise<boolean> {
  try {
    const res = await getPool().query(
      `INSERT INTO auth_throttle (key_hash, attempts, reset_at)
       VALUES ($1, 1, NOW() + ($2::bigint * INTERVAL '1 millisecond'))
       ON CONFLICT (key_hash) DO UPDATE
       SET attempts = CASE WHEN auth_throttle.reset_at <= NOW() THEN 1 ELSE auth_throttle.attempts + 1 END,
           reset_at = CASE WHEN auth_throttle.reset_at <= NOW() THEN EXCLUDED.reset_at ELSE auth_throttle.reset_at END
       RETURNING attempts`,
      [hashKey(key), windowMs]
    );
    return Number(res.rows[0]?.attempts ?? 0) > max;
  } catch {
    // Database unreachable: keep at least the per-instance protection.
    return checkSlidingRateLimit(key, max, windowMs);
  }
}

export async function clearThrottle(key: string): Promise<void> {
  await getPool().query("DELETE FROM auth_throttle WHERE key_hash = $1 OR reset_at <= NOW()", [
    hashKey(key),
  ]);
}
