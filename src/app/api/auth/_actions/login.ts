import { NextResponse } from "next/server";
import { createSessionToken, hashPassword, SESSION_COOKIE_NAME, verifyPassword } from "@/lib/auth";
import { clearThrottle, isThrottled } from "@/lib/auth-throttle";
import { hashSessionToken } from "@/lib/crypto";
import {
  getMemoryStore,
  getPool,
  isAdminEmail,
  isDatabaseReady,
  loadBootstrapData,
  seedNewUserWorkspace,
} from "@/lib/db";
import { create2faChallengeToken } from "@/lib/totp";
import { LoginSchema } from "./schemas";
import { isRateLimited, isSecureRequest, NO_STORE_HEADERS, RATE_WINDOW_MS } from "./shared";
import { verifyLegacySupabaseV1Password } from "./v1-bridge";

const MAX_FAILURES_PER_ACCOUNT = 10;

export async function login(request: Request, raw: unknown): Promise<NextResponse> {
  if (await isRateLimited(request)) {
    return NextResponse.json(
      { error: "Trop de tentatives de connexion. Réessaie dans quelques minutes." },
      { status: 429 }
    );
  }
  const body = LoginSchema.parse(raw);
  const email = body.email.trim().toLowerCase();
  const accountKey = `login:${email}`;
  if (await isThrottled(accountKey, MAX_FAILURES_PER_ACCOUNT, RATE_WINDOW_MS)) {
    return NextResponse.json(
      { error: "Trop de tentatives de connexion. Réessaie dans quelques minutes." },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }
  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

  let loggedUserId: string | undefined;
  if (await isDatabaseReady()) {
    const pool = getPool();
    const uRes = await pool.query(
      "SELECT id, password_hash, mfa_enabled, totp_secret_encrypted FROM users WHERE LOWER(email) = $1 LIMIT 1",
      [email]
    );
    let userRow = uRes.rows[0];
    let passwordValid =
      Boolean(userRow) &&
      ((await verifyPassword(body.password, userRow.password_hash)) ||
        (body.password !== body.password.trim() &&
          (await verifyPassword(body.password.trim(), userRow.password_hash))));

    // Passerelle pour les anciens comptes V1 (Supabase Auth), à la première connexion seulement :
    // dès qu'un compte V2 existe, seul son mot de passe V2 est accepté.
    if (!userRow) {
      const cleanPwd = body.password.trim();
      const legacy = await verifyLegacySupabaseV1Password(email, cleanPwd);
      if (legacy.ok) {
        const migratedHash = await hashPassword(cleanPwd);
        const inserted = await pool.query(
          `INSERT INTO users (email, display_name, password_hash, is_admin, email_verified)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [
            email,
            legacy.displayName,
            migratedHash,
            legacy.emailVerified && isAdminEmail(email),
            legacy.emailVerified,
          ]
        );
        const migratedId = inserted.rows[0].id as string;
        await seedNewUserWorkspace(migratedId);
        userRow = {
          id: migratedId,
          password_hash: migratedHash,
          mfa_enabled: false,
          totp_secret_encrypted: null,
        };
        passwordValid = true;
      }
    }

    if (!passwordValid || !userRow) {
      return NextResponse.json(
        { error: "Identifiants incorrects." },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    await clearThrottle(accountKey);

    // Si la double authentification 2FA (TOTP) est active, NE PAS émettre de session tant que le code n'est pas validé
    if (Boolean(userRow.mfa_enabled) && Boolean(userRow.totp_secret_encrypted)) {
      const challengeToken = create2faChallengeToken(String(userRow.id), email);
      return NextResponse.json(
        {
          requires2fa: true,
          challengeToken,
          email,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    loggedUserId = userRow.id as string;
    await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
    await pool.query(
      `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash, loggedUserId, expires]
    );
  } else {
    const store = getMemoryStore();
    if (store.user) {
      store.user.email = email;
      store.user.is_admin = isAdminEmail(email);
    }
  }

  const data = await loadBootstrapData(loggedUserId);
  const res = NextResponse.json(data, { headers: NO_STORE_HEADERS });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    expires,
  });
  return res;
}
