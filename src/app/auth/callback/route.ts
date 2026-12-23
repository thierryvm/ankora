import { randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  createSessionToken,
  GOOGLE_PKCE_COOKIE,
  hashPassword,
  PENDING_2FA_COOKIE,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { hashSessionToken } from "@/lib/crypto";
import {
  ensureFeatureTables,
  getPool,
  isAdminEmail,
  isDatabaseReady,
  seedNewUserWorkspace,
} from "@/lib/db";
import { create2faChallengeToken } from "@/lib/totp";

function getPublicOrigin(request: NextRequest): string {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

function redirectWithError(origin: string, code: string, isHttps: boolean) {
  const res = NextResponse.redirect(new URL(`/?auth_error=${encodeURIComponent(code)}`, origin));
  res.headers.set("Cache-Control", "no-store, max-age=0");
  res.cookies.set(GOOGLE_PKCE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 0,
  });
  return res;
}

async function claimUnverifiedAccount(userId: string): Promise<void> {
  const unguessableHash = await hashPassword(randomBytes(48).toString("hex"));
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM user_sessions WHERE user_id = $1", [userId]);
    await client.query("DELETE FROM user_passkeys WHERE user_id = $1", [userId]);
    await client.query(
      `UPDATE users
       SET email_verified = TRUE, password_hash = $2, passkey_enabled = FALSE,
           totp_pending_secret_encrypted = NULL
       WHERE id = $1`,
      [userId, unguessableHash]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request);
  const isHttps = origin.startsWith("https://");
  const url = request.nextUrl;

  const oauthError = url.searchParams.get("error");
  if (oauthError) {
    return redirectWithError(origin, "google_cancelled", isHttps);
  }

  const code = url.searchParams.get("code");
  const codeVerifier = request.cookies.get(GOOGLE_PKCE_COOKIE)?.value;
  if (!code || !codeVerifier) {
    return redirectWithError(origin, "google_session_expired", isHttps);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return redirectWithError(origin, "google_unavailable", isHttps);
  }

  try {
    // Échange PKCE côté serveur uniquement (le jeton ne transite jamais par le navigateur)
    const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=pkce`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({
        auth_code: code,
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      return redirectWithError(origin, "google_exchange_failed", isHttps);
    }

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      user?: {
        email?: string;
        email_confirmed_at?: string | null;
        user_metadata?: {
          full_name?: string;
          name?: string;
        };
      };
    };

    const rawEmail = tokenJson.user?.email?.trim().toLowerCase();
    if (!rawEmail || !tokenJson.user?.email_confirmed_at) {
      return redirectWithError(origin, "google_email_unverified", isHttps);
    }

    const displayName = (
      tokenJson.user?.user_metadata?.full_name ||
      tokenJson.user?.user_metadata?.name ||
      rawEmail.split("@")[0] ||
      "Utilisateur"
    )
      .trim()
      .slice(0, 60);

    if (!(await isDatabaseReady())) {
      return redirectWithError(origin, "service_unavailable", isHttps);
    }

    await ensureFeatureTables();
    const pool = getPool();

    const existingRes = await pool.query(
      `SELECT id, mfa_enabled, totp_secret_encrypted, email_verified
       FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [rawEmail]
    );

    let userId: string;
    let requires2fa = false;

    if (existingRes.rows[0]) {
      const row = existingRes.rows[0];
      userId = String(row.id);
      requires2fa = Boolean(row.mfa_enabled) && Boolean(row.totp_secret_encrypted);
      if (!row.email_verified && !requires2fa) {
        // Google proves who owns this address; whoever opened the account before never did,
        // so every other way in is closed. With 2FA on, the code stays mandatory instead.
        await claimUnverifiedAccount(userId);
      }
    } else {
      // Nouveau compte Google : espace 100 % vierge et privé (mot de passe aléatoire fort non devinable)
      const unguessableHash = await hashPassword(randomBytes(48).toString("hex"));
      const inserted = await pool.query(
        `INSERT INTO users (email, display_name, password_hash, is_admin, email_verified)
         VALUES ($1, $2, $3, $4, TRUE) RETURNING id`,
        [rawEmail, displayName, unguessableHash, isAdminEmail(rawEmail)]
      );
      userId = String(inserted.rows[0].id);
      await seedNewUserWorkspace(userId);
    }

    // Si la 2FA est active sur ce compte, NE PAS ouvrir la session avant le code à 6 chiffres
    if (requires2fa) {
      const challengeToken = create2faChallengeToken(userId, rawEmail);
      const res = NextResponse.redirect(new URL("/?pending_2fa=1", origin));
      res.headers.set("Cache-Control", "no-store, max-age=0");
      res.cookies.set(GOOGLE_PKCE_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 0,
      });
      res.cookies.set(PENDING_2FA_COOKIE, challengeToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 300, // 5 minutes
      });
      return res;
    }

    const sessionToken = createSessionToken();
    const sessionHash = hashSessionToken(sessionToken);
    const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

    await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
    await pool.query(
      `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
      [sessionHash, userId, expires]
    );

    const res = NextResponse.redirect(new URL("/", origin));
    res.headers.set("Cache-Control", "no-store, max-age=0");
    res.cookies.set(GOOGLE_PKCE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 0,
    });
    res.cookies.set(PENDING_2FA_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 0,
    });
    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      expires,
    });
    return res;
  } catch {
    return redirectWithError(origin, "google_exchange_failed", isHttps);
  }
}
