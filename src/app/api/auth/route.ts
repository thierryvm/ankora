import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import {
  createSessionToken,
  getSessionCookie,
  hashPassword,
  SESSION_COOKIE_NAME,
  verifyPassword,
} from "@/lib/auth";
import { clearThrottle, isThrottled } from "@/lib/auth-throttle";
import { decryptSensitiveField, hashSessionToken } from "@/lib/crypto";
import { requireConfirmedIdentity } from "@/lib/identity";
import { extractClientIp } from "@/lib/rate-limit";
import {
  consumeBackupCode,
  create2faChallengeToken,
  verify2faChallengeToken,
  verifyTotpCode,
} from "@/lib/totp";
import {
  ensureFeatureTables,
  getAuthenticatedUser,
  getMemoryStore,
  getPool,
  isAdminEmail,
  isDatabaseReady,
  loadBootstrapData,
  seedNewUserWorkspace,
} from "@/lib/db";

// Protection anti-brute-force (compteurs partagés en base, fenêtre de 15 min)
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS_PER_IP = 12;
const MAX_FAILURES_PER_ACCOUNT = 10;
const MAX_CHALLENGE_FAILURES = 5;
const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

function isRateLimited(request: Request): Promise<boolean> {
  return isThrottled(`auth-ip:${extractClientIp(request)}`, MAX_ATTEMPTS_PER_IP, RATE_WINDOW_MS);
}

function isSecureRequest(request: Request): boolean {
  const proto = request.headers.get("x-forwarded-proto") || "";
  return proto === "https" || request.url.startsWith("https://");
}

const StrongPasswordSchema = z
  .string()
  .min(8, "8 caractères minimum")
  .regex(/[A-Z]/, "Ajoute au moins une lettre majuscule")
  .regex(/[0-9]/, "Ajoute au moins un chiffre");

const RegisterSchema = z.object({
  action: z.literal("register"),
  email: z.string().email("Adresse e-mail invalide"),
  display_name: z.string().min(1).max(60),
  password: StrongPasswordSchema,
});

const LoginSchema = z.object({
  action: z.literal("login"),
  email: z.string().email(),
  password: z.string().min(1),
});

const Verify2faSchema = z.object({
  action: z.literal("verify_2fa"),
  challengeToken: z.string().min(10),
  code: z.string().min(6, "Saisis ton code à 6 chiffres ou code de secours").max(32),
});

const LogoutSchema = z.object({
  action: z.literal("logout"),
});

const DeleteAccountSchema = z.object({
  action: z.literal("delete_account"),
  confirm_text: z.string().trim().refine((v) => v.toUpperCase() === "SUPPRIMER", {
    message: "Tape SUPPRIMER pour confirmer l'effacement définitif.",
  }),
  current_password: z.string().max(200).optional(),
});

const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const UpdateProfileSchema = z.object({
  action: z.literal("update_profile"),
  display_name: z.string().min(1).max(60).optional(),
  email: z.string().email().optional(),
  current_password: z.string().max(200).optional(),
  avatar_url: z
    .string()
    .max(260_000, "Image trop volumineuse après compression.")
    .refine(
      (v) => v === "" || SAFE_AVATAR_DATA_URL_RE.test(v),
      "Format d'image non pris en charge (utilise JPEG, PNG, WebP ou HEIC)."
    )
    .nullable()
    .optional(),
  enabled_modules: z
    .object({
      taxes: z.boolean(),
      commitments: z.boolean(),
      lissage: z.boolean(),
      csvImport: z.boolean(),
    })
    .optional(),
});

const ChangePasswordSchema = z.object({
  action: z.literal("change_password"),
  current_password: z.string().min(1),
  new_password: StrongPasswordSchema,
});

async function verifyLegacySupabaseV1Password(
  email: string,
  password: string
): Promise<{ ok: boolean; displayName: string; emailVerified: boolean }> {
  const refused = { ok: false, displayName: "", emailVerified: false };
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnon) return refused;
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: supabaseAnon,
      },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) return refused;
    const json = (await res.json().catch(() => ({}))) as {
      user?: {
        email_confirmed_at?: string | null;
        user_metadata?: { full_name?: string; name?: string };
      };
    };
    const metaName =
      json.user?.user_metadata?.full_name ||
      json.user?.user_metadata?.name ||
      email.split("@")[0] ||
      "Utilisateur";
    return {
      ok: true,
      displayName: metaName,
      emailVerified: Boolean(json.user?.email_confirmed_at),
    };
  } catch {
    return refused;
  }
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    if (raw.action !== "logout") {
      if (await isDatabaseReady()) {
        await ensureFeatureTables();
      } else if (process.env.VERCEL === "1" || process.env.ANKORA_STRICT_DB === "true") {
        // The in-memory demo mode is for local use only: never let anyone in without a database.
        return NextResponse.json(
          { error: "Service temporairement indisponible. Réessaie dans un instant." },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
    }

    if (raw.action === "logout") {
      LogoutSchema.parse(raw);
      const token = await getSessionCookie();
      if (token && (await isDatabaseReady())) {
        await getPool().query("DELETE FROM user_sessions WHERE token = $1 OR token = $2", [
          hashSessionToken(token),
          token,
        ]);
      }
      const res = NextResponse.json({ ok: true });
      res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(request),
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    if (raw.action === "register") {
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

    if (raw.action === "login") {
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
        await ensureFeatureTables();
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

    if (raw.action === "verify_2fa") {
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
      if (await isThrottled(codeKey, MAX_CHALLENGE_FAILURES, RATE_WINDOW_MS)) {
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

      await ensureFeatureTables();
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

    if (raw.action === "update_profile") {
      const body = UpdateProfileSchema.parse(raw);
      if (await isDatabaseReady()) {
        const currentUser = await getAuthenticatedUser();
        if (!currentUser) {
          return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
        }
        const pool = getPool();
        const requestedEmail = body.email ? body.email.trim().toLowerCase() : null;
        if (requestedEmail && requestedEmail !== currentUser.email.trim().toLowerCase()) {
          if (!currentUser.is_admin && isAdminEmail(requestedEmail)) {
            return NextResponse.json(
              { error: "Cette adresse e-mail n'est pas autorisée." },
              { status: 403, headers: NO_STORE_HEADERS }
            );
          }
          const dup = await pool.query(
            "SELECT id FROM users WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1",
            [requestedEmail, currentUser.id]
          );
          if (dup.rows.length > 0) {
            return NextResponse.json(
              { error: "Cette adresse e-mail est déjà utilisée par un autre compte." },
              { status: 409, headers: NO_STORE_HEADERS }
            );
          }
          const refused = await requireConfirmedIdentity(currentUser.id, body.current_password);
          if (refused) return refused;
        }
        const hasAvatarUpdate = body.avatar_url !== undefined;
        const nextAvatarValue = body.avatar_url ? body.avatar_url : null;
        await pool.query(
          `UPDATE users
           SET display_name = COALESCE($1, display_name),
               email_verified = email_verified AND ($2::text IS NULL OR LOWER(email) = $2),
               email = COALESCE($2, email),
               enabled_modules = COALESCE($3::jsonb, enabled_modules),
               avatar_url = CASE WHEN $4::boolean THEN $5 ELSE avatar_url END
           WHERE id = $6`,
          [
            body.display_name ?? null,
            requestedEmail,
            body.enabled_modules ? JSON.stringify(body.enabled_modules) : null,
            hasAvatarUpdate,
            nextAvatarValue,
            currentUser.id,
          ]
        );
        return NextResponse.json(await loadBootstrapData(currentUser.id), {
          headers: NO_STORE_HEADERS,
        });
      } else {
        const store = getMemoryStore();
        if (store.user) {
          if (body.display_name !== undefined) store.user.display_name = body.display_name;
          if (body.email !== undefined) store.user.email = body.email;
          if (body.avatar_url !== undefined) store.user.avatar_url = body.avatar_url || null;
          if (body.enabled_modules !== undefined) store.user.enabled_modules = body.enabled_modules;
        }
        return NextResponse.json(await loadBootstrapData());
      }
    }

    if (raw.action === "change_password") {
      const body = ChangePasswordSchema.parse(raw);
      if (await isDatabaseReady()) {
        const currentUser = await getAuthenticatedUser();
        if (!currentUser) {
          return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
        }
        const pool = getPool();
        const passwordKey = `identity:${currentUser.id}`;
        if (await isThrottled(passwordKey, 8, RATE_WINDOW_MS)) {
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
        await clearThrottle(passwordKey);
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

    if (raw.action === "delete_account") {
      const body = DeleteAccountSchema.parse(raw);
      if (await isDatabaseReady()) {
        const currentUser = await getAuthenticatedUser();
        if (!currentUser) {
          return NextResponse.json({ error: "Authentification requise." }, { status: 401 });
        }
        const refused = await requireConfirmedIdentity(currentUser.id, body.current_password);
        if (refused) return refused;
        const pool = getPool();
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          await client.query("DELETE FROM user_sessions WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM user_passkeys WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM transactions WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM commitment_phases WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM commitments WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM recurring_items WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM accounts WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM category_budgets WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM savings_goals WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM user_feedback WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM app_settings WHERE user_id = $1", [currentUser.id]);
          await client.query("DELETE FROM users WHERE id = $1", [currentUser.id]);
          await client.query("COMMIT");
        } catch (delErr) {
          await client.query("ROLLBACK");
          throw delErr;
        } finally {
          client.release();
        }
      } else {
        const store = getMemoryStore();
        store.user = null;
        store.accounts = [];
        store.recurringItems = [];
        store.commitments = [];
        store.transactions = [];
        store.categoryBudgets = [];
        store.savingsGoals = [];
        store.feedbackItems = [];
      }
      const res = NextResponse.json({ ok: true, deleted: true }, { headers: NO_STORE_HEADERS });
      res.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureRequest(request),
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    return NextResponse.json({ error: "Action inconnue" }, { status: 400 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Paramètres d'authentification invalides." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Erreur d'authentification. Réessaie dans un instant." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
