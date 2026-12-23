import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createSessionToken, hashPassword, SESSION_COOKIE_NAME } from "@/lib/auth";
import { hashSessionToken } from "@/lib/crypto";
import {
  getMemoryStore,
  getPool,
  isAdminEmail,
  isDatabaseReady,
  loadBootstrapData,
  seedNewUserWorkspace,
} from "@/lib/db";
import { RegisterSchema } from "./schemas";
import { isRateLimited, isSecureRequest, NO_STORE_HEADERS } from "./shared";

export async function register(request: Request, raw: unknown): Promise<NextResponse> {
  if (await isRateLimited(request)) {
    return NextResponse.json(
      { error: "Trop de tentatives. Réessaie dans quelques minutes." },
      { status: 429 }
    );
  }
  const body = RegisterSchema.parse(raw);
  const email = body.email.trim().toLowerCase();
  const pwHash = await hashPassword(body.password);
  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

  let newUserId: string | undefined;
  if (await isDatabaseReady()) {
    const pool = getPool();
    const existing = await pool.query("SELECT id FROM users WHERE LOWER(email) = $1", [email]);
    if (existing.rows.length > 0) {
      return NextResponse.json(
        {
          error:
            "Impossible de finaliser l'inscription avec cette adresse. Si tu as déjà un compte, connecte-toi.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    // Un e-mail non vérifié ne donne jamais les droits administrateur.
    const inserted = await pool.query(
      `INSERT INTO users (email, display_name, password_hash)
       VALUES ($1, $2, $3) RETURNING id`,
      [email, body.display_name.trim(), pwHash]
    );
    newUserId = inserted.rows[0].id as string;

    // Créer son propre espace vierge (0 donnée d'un autre compte)
    await seedNewUserWorkspace(newUserId);

    await pool.query(
      `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash, newUserId, expires]
    );
  } else {
    const store = getMemoryStore();
    store.user = {
      id: randomUUID(),
      email,
      display_name: body.display_name.trim(),
      is_admin: isAdminEmail(email),
      passkey_enabled: false,
      mfa_enabled: false,
      enabled_modules: { taxes: false, commitments: false, lissage: true, csvImport: true },
    };
  }

  const data = await loadBootstrapData(newUserId);
  const res = NextResponse.json(data);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    expires,
  });
  return res;
}
