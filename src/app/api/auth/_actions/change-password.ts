import { NextResponse } from "next/server";
import { getSessionCookie, hashPassword, verifyPassword } from "@/lib/auth";
import { clearThrottle, isThrottled } from "@/lib/auth-throttle";
import { hashSessionToken } from "@/lib/crypto";
import { getAuthenticatedUser, getPool, isDatabaseReady } from "@/lib/db";
import { ChangePasswordSchema } from "./schemas";
import { NO_STORE_HEADERS, RATE_WINDOW_MS } from "./shared";

export async function changePassword(request: Request, raw: unknown): Promise<NextResponse> {
  const body = ChangePasswordSchema.parse(raw);
  if (await isDatabaseReady()) {
    const currentUser = await getAuthenticatedUser();
    if (!currentUser) {
      return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
    }
    const pool = getPool();
    const attemptKey = `identity:${currentUser.id}`;
    if (await isThrottled(attemptKey, 8, RATE_WINDOW_MS)) {
      return NextResponse.json(
        { error: "Trop de tentatives. Réessaie dans quelques minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }
    const uRes = await pool.query("SELECT password_hash FROM users WHERE id = $1", [
      currentUser.id,
    ]);
    const row = uRes.rows[0];
    if (!row || !(await verifyPassword(body.current_password, row.password_hash))) {
      return NextResponse.json({ error: "Mot de passe actuel incorrect." }, { status: 401 });
    }
    await clearThrottle(attemptKey);
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [
      await hashPassword(body.new_password),
      currentUser.id,
    ]);
    // Révoquer toutes les autres sessions actives de cet utilisateur (garde uniquement la session courante)
    const currentToken = await getSessionCookie();
    if (currentToken) {
      await pool.query(
        "DELETE FROM user_sessions WHERE user_id = $1 AND token <> $2 AND token <> $3",
        [currentUser.id, hashSessionToken(currentToken), currentToken]
      );
    }
  }
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
