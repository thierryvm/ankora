import { NextResponse } from "next/server";
import { getSessionCookie, verifyPassword } from "@/lib/auth";
import { clearThrottle, isThrottled } from "@/lib/auth-throttle";
import { hashSessionToken } from "@/lib/crypto";
import { getPool } from "@/lib/db";

const FRESH_SESSION_MINUTES = 10;
const MAX_PASSWORD_ATTEMPTS = 8;
const WINDOW_MS = 15 * 60 * 1000;
const HEADERS = { "Cache-Control": "no-store, max-age=0" };

/**
 * Extra check before a sensitive action (e-mail change, account deletion, new
 * passkey, 2FA setup). Accepts the password, or a session opened less than ten
 * minutes ago: accounts created with Google have no password to type.
 * Returns null when the identity is confirmed, else the response to send.
 */
export async function requireConfirmedIdentity(
  userId: string,
  password: string | undefined
): Promise<NextResponse | null> {
  const pool = getPool();
  const token = await getSessionCookie();
  if (token) {
    const fresh = await pool.query(
      `SELECT 1 FROM user_sessions
       WHERE user_id = $1 AND (token = $2 OR token = $3)
         AND created_at > NOW() - ($4::int * INTERVAL '1 minute')`,
      [userId, hashSessionToken(token), token, FRESH_SESSION_MINUTES]
    );
    if (fresh.rows.length > 0) return null;
  }

  if (!password) {
    return NextResponse.json(
      {
        code: "reauth_required",
        error:
          "Confirme ton mot de passe pour continuer. Compte Google : déconnecte-toi, reconnecte-toi, puis réessaie.",
      },
      { status: 403, headers: HEADERS }
    );
  }

  const throttleKey = `identity:${userId}`;
  if (await isThrottled(throttleKey, MAX_PASSWORD_ATTEMPTS, WINDOW_MS)) {
    return NextResponse.json(
      { code: "reauth_required", error: "Trop de tentatives. Réessaie dans quelques minutes." },
      { status: 429, headers: HEADERS }
    );
  }
  const res = await pool.query("SELECT password_hash FROM users WHERE id = $1", [userId]);
  const storedHash = res.rows[0]?.password_hash as string | undefined;
  if (!storedHash || !(await verifyPassword(password, storedHash))) {
    return NextResponse.json(
      { code: "reauth_required", error: "Mot de passe incorrect." },
      { status: 403, headers: HEADERS }
    );
  }
  await clearThrottle(throttleKey);
  return null;
}
