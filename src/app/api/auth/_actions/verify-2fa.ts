import { NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { clearThrottle, isThrottled } from "@/lib/auth-throttle";
import { decryptSensitiveField, hashSessionToken } from "@/lib/crypto";
import { getPool, isDatabaseReady, loadBootstrapData } from "@/lib/db";
import { consumeBackupCode, verify2faChallengeToken, verifyTotpCode } from "@/lib/totp";
import { Verify2faSchema } from "./schemas";
import { isRateLimited, isSecureRequest, NO_STORE_HEADERS, RATE_WINDOW_MS } from "./shared";

const MAX_CODE_FAILURES = 5;

export async function verify2fa(request: Request, raw: unknown): Promise<NextResponse> {
  if (await isRateLimited(request)) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessaie dans quelques minutes." },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }
  const body = Verify2faSchema.parse(raw);
  const challenge = verify2faChallengeToken(body.challengeToken);
  if (!challenge) {
    return NextResponse.json(
      {
        error:
          "Ta session de vérification a expiré (5 min). Reconnecte-toi avec ton mot de passe.",
      },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  // Compté par compte, pas par défi : redemander un défi ne remet pas le compteur à zéro.
  const codeKey = `2fa:${challenge.uid}`;
  if (await isThrottled(codeKey, MAX_CODE_FAILURES, RATE_WINDOW_MS)) {
    return NextResponse.json(
      {
        error:
          "Trop de codes incorrects. Attends quelques minutes avant de réessayer.",
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  if (!(await isDatabaseReady())) {
    return NextResponse.json(
      { error: "Base de données temporairement indisponible." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const pool = getPool();
  const uRes = await pool.query(
    `SELECT id, mfa_enabled, totp_secret_encrypted, totp_last_used_step, totp_backup_codes
     FROM users WHERE id = $1 LIMIT 1`,
    [challenge.uid]
  );
  const userRow = uRes.rows[0];
  if (!userRow || !userRow.mfa_enabled || !userRow.totp_secret_encrypted) {
    return NextResponse.json(
      { error: "Vérification 2FA impossible pour ce compte." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const secret = decryptSensitiveField(userRow.totp_secret_encrypted as string);
  const lastStep =
    userRow.totp_last_used_step !== null && userRow.totp_last_used_step !== undefined
      ? Number(userRow.totp_last_used_step)
      : null;
  const storedBackups: string[] = Array.isArray(userRow.totp_backup_codes)
    ? userRow.totp_backup_codes
    : [];

  let usedBackupCode = false;
  const totpCheck = secret ? verifyTotpCode(secret, body.code, lastStep) : { ok: false as const };
  if (totpCheck.ok) {
    await pool.query("UPDATE users SET totp_last_used_step = $1 WHERE id = $2", [
      totpCheck.step,
      challenge.uid,
    ]);
  } else {
    const backupCheck = consumeBackupCode(body.code, storedBackups);
    if (!backupCheck.ok) {
      return NextResponse.json(
        {
          error:
            "Code invalide ou déjà utilisé. Saisis le code à 6 chiffres actuel de ton application ou un code de secours.",
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
    usedBackupCode = true;
    await pool.query("UPDATE users SET totp_backup_codes = $1::jsonb WHERE id = $2", [
      JSON.stringify(backupCheck.remainingHashes),
      challenge.uid,
    ]);
  }

  await clearThrottle(codeKey);
  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

  await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
  await pool.query(
    `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
    [tokenHash, challenge.uid, expires]
  );

  const data = await loadBootstrapData(challenge.uid);
  const res = NextResponse.json(
    { ...(data ?? {}), usedBackupCode },
    { headers: NO_STORE_HEADERS }
  );
  res.cookies.set("ankora_2fa_pending", "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 0,
  });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    expires,
  });
  return res;
}
