import { NextResponse, type NextRequest } from "next/server";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { z } from "zod";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  WEBAUTHN_CHALLENGE_COOKIE,
} from "@/lib/auth";
import { hashSessionToken } from "@/lib/crypto";
import {
  ensureFeatureTables,
  getPool,
  isDatabaseReady,
  loadBootstrapData,
  requireApiUser,
} from "@/lib/db";
import {
  resolveWebAuthnRp,
  signWebAuthnChallenge,
  verifyWebAuthnChallengeCookie,
} from "@/lib/webauthn";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

// Rate limit léger anti-brute-force sur les requêtes publiques Passkey
const passkeyAttempts = new Map<string, number[]>();
const PASSKEY_WINDOW_MS = 10 * 60 * 1000;
const MAX_PASSKEY_ATTEMPTS = 20;

function isPasskeyRateLimited(request: NextRequest): boolean {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "local";
  const now = Date.now();
  const recent = (passkeyAttempts.get(ip) ?? []).filter((t) => now - t < PASSKEY_WINDOW_MS);
  if (recent.length >= MAX_PASSKEY_ATTEMPTS) {
    passkeyAttempts.set(ip, recent);
    return true;
  }
  recent.push(now);
  passkeyAttempts.set(ip, recent);
  return false;
}

const PasskeyActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("register_options") }),
  z.object({
    action: z.literal("register_verify"),
    response: z.unknown(),
    device_name: z.string().min(1).max(60).optional(),
  }),
  z.object({
    action: z.literal("delete"),
    credentialId: z.string().min(4).max(512),
  }),
  z.object({
    action: z.literal("login_options"),
    email: z.string().email().optional().or(z.literal("")),
  }),
  z.object({
    action: z.literal("login_verify"),
    response: z.unknown(),
  }),
]);

async function listUserPasskeys(userId: string) {
  const pool = getPool();
  const res = await pool.query(
    `SELECT id, device_name, backed_up, created_at, last_used_at
     FROM user_passkeys
     WHERE user_id = $1
     ORDER BY created_at DESC`,
    [userId]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    device_name: String(r.device_name || "Appareil"),
    backed_up: Boolean(r.backed_up),
    created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at || ""),
    last_used_at:
      r.last_used_at instanceof Date
        ? r.last_used_at.toISOString()
        : r.last_used_at
          ? String(r.last_used_at)
          : null,
  }));
}

export async function GET() {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;
    if (!auth.isDb) {
      return NextResponse.json({ passkeys: [] }, { headers: NO_STORE_HEADERS });
    }
    await ensureFeatureTables();
    const passkeys = await listUserPasskeys(auth.user.id);
    return NextResponse.json({ passkeys }, { headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "Impossible de charger vos clés d'accès." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    if (isPasskeyRateLimited(request)) {
      return NextResponse.json(
        { error: "Trop de tentatives. Patientez quelques minutes." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    if (!(await isDatabaseReady())) {
      return NextResponse.json(
        { error: "Service temporairement indisponible." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    await ensureFeatureTables();
    const raw = await request.json();
    const body = PasskeyActionSchema.parse(raw);
    const { rpName, rpID, expectedOrigin, isHttps } = resolveWebAuthnRp(request);
    const pool = getPool();

    // --------------------------------------------------------
    // 1. OPTIONS D'ENREGISTREMENT (utilisateur connecté)
    // --------------------------------------------------------
    if (body.action === "register_options") {
      const auth = await requireApiUser();
      if (!auth.ok) return auth.response;

      const existing = await pool.query(
        `SELECT id, transports FROM user_passkeys WHERE user_id = $1`,
        [auth.user.id]
      );

      const excludeCredentials = existing.rows.map((r) => ({
        id: String(r.id),
        transports: Array.isArray(r.transports)
          ? (r.transports as AuthenticatorTransport[])
          : undefined,
      }));

      const options = await generateRegistrationOptions({
        rpName,
        rpID,
        userID: new Uint8Array(Buffer.from(auth.user.id, "utf8")),
        userName: auth.user.email,
        userDisplayName: auth.user.display_name || auth.user.email,
        attestationType: "none",
        excludeCredentials,
        authenticatorSelection: {
          residentKey: "preferred",
          userVerification: "preferred",
        },
      });

      const signedCookie = signWebAuthnChallenge({
        challenge: options.challenge,
        purpose: "register",
        uid: auth.user.id,
      });

      const res = NextResponse.json({ options }, { headers: NO_STORE_HEADERS });
      res.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, signedCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 300,
      });
      return res;
    }

    // --------------------------------------------------------
    // 2. VÉRIFICATION D'ENREGISTREMENT (utilisateur connecté)
    // --------------------------------------------------------
    if (body.action === "register_verify") {
      const auth = await requireApiUser();
      if (!auth.ok) return auth.response;

      const rawCookie = request.cookies.get(WEBAUTHN_CHALLENGE_COOKIE)?.value;
      const challengeData = verifyWebAuthnChallengeCookie(rawCookie, "register", auth.user.id);
      if (!challengeData) {
        return NextResponse.json(
          { error: "Le défi d'enregistrement a expiré. Relancez l'ajout de la clé d'accès." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const verification = await verifyRegistrationResponse({
        response: body.response as RegistrationResponseJSON,
        expectedChallenge: challengeData.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        requireUserVerification: false,
      });

      if (!verification.verified || !verification.registrationInfo) {
        return NextResponse.json(
          { error: "Impossible de vérifier cette clé d'accès. Réessayez." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const { credential, credentialBackedUp } = verification.registrationInfo;
      const deviceName = (body.device_name || "Clé d'accès").trim().slice(0, 60);
      const transports = Array.isArray(credential.transports) ? credential.transports : [];

      await pool.query(
        `INSERT INTO user_passkeys (id, user_id, public_key, counter, device_name, transports, backed_up)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
         ON CONFLICT (id) DO UPDATE
         SET public_key = EXCLUDED.public_key,
             counter = EXCLUDED.counter,
             device_name = EXCLUDED.device_name,
             transports = EXCLUDED.transports,
             backed_up = EXCLUDED.backed_up`,
        [
          credential.id,
          auth.user.id,
          Buffer.from(credential.publicKey),
          credential.counter,
          deviceName,
          JSON.stringify(transports),
          Boolean(credentialBackedUp),
        ]
      );

      await pool.query("UPDATE users SET passkey_enabled = TRUE WHERE id = $1", [auth.user.id]);

      const [passkeys, bootstrap] = await Promise.all([
        listUserPasskeys(auth.user.id),
        loadBootstrapData(auth.user.id),
      ]);

      const res = NextResponse.json(
        { ok: true, passkeys, bootstrap },
        { headers: NO_STORE_HEADERS }
      );
      res.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 0,
      });
      return res;
    }

    // --------------------------------------------------------
    // 3. SUPPRESSION D'UNE CLÉ D'ACCÈS (utilisateur connecté)
    // --------------------------------------------------------
    if (body.action === "delete") {
      const auth = await requireApiUser();
      if (!auth.ok) return auth.response;

      await pool.query(`DELETE FROM user_passkeys WHERE id = $1 AND user_id = $2`, [
        body.credentialId,
        auth.user.id,
      ]);

      const passkeys = await listUserPasskeys(auth.user.id);
      await pool.query("UPDATE users SET passkey_enabled = $1 WHERE id = $2", [
        passkeys.length > 0,
        auth.user.id,
      ]);
      const bootstrap = await loadBootstrapData(auth.user.id);
      return NextResponse.json(
        { ok: true, passkeys, bootstrap },
        { headers: NO_STORE_HEADERS }
      );
    }

    // --------------------------------------------------------
    // 4. OPTIONS DE CONNEXION PAR CLÉ D'ACCÈS (public)
    // --------------------------------------------------------
    if (body.action === "login_options") {
      let allowCredentials:
        | { id: string; transports?: AuthenticatorTransport[] }[]
        | undefined;

      const cleanEmail = body.email?.trim().toLowerCase();
      if (cleanEmail) {
        const creds = await pool.query(
          `SELECT pk.id, pk.transports
           FROM user_passkeys pk
           JOIN users u ON u.id = pk.user_id
           WHERE LOWER(u.email) = $1`,
          [cleanEmail]
        );
        if (creds.rows.length > 0) {
          allowCredentials = creds.rows.map((r) => ({
            id: String(r.id),
            transports: Array.isArray(r.transports)
              ? (r.transports as AuthenticatorTransport[])
              : undefined,
          }));
        }
      }

      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: "preferred",
        allowCredentials,
      });

      const signedCookie = signWebAuthnChallenge({
        challenge: options.challenge,
        purpose: "login",
      });

      const res = NextResponse.json({ options }, { headers: NO_STORE_HEADERS });
      res.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, signedCookie, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttps,
        path: "/",
        maxAge: 300,
      });
      return res;
    }

    // --------------------------------------------------------
    // 5. VÉRIFICATION DE CONNEXION PAR CLÉ D'ACCÈS (public)
    // --------------------------------------------------------
    if (body.action === "login_verify") {
      const rawCookie = request.cookies.get(WEBAUTHN_CHALLENGE_COOKIE)?.value;
      const challengeData = verifyWebAuthnChallengeCookie(rawCookie, "login");
      if (!challengeData) {
        return NextResponse.json(
          { error: "Le défi de connexion a expiré. Cliquez à nouveau sur Clé d'accès." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const authResponse = body.response as AuthenticationResponseJSON;
      if (!authResponse?.id) {
        return NextResponse.json(
          { error: "Réponse de clé d'accès invalide." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const credRes = await pool.query(
        `SELECT id, user_id, public_key, counter, transports
         FROM user_passkeys
         WHERE id = $1
         LIMIT 1`,
        [authResponse.id]
      );
      const credRow = credRes.rows[0];
      if (!credRow) {
        return NextResponse.json(
          { error: "Clé d'accès non reconnue sur Ankora. Connectez-vous d'abord par e-mail ou Google pour l'enregistrer." },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      const pkBytes = new Uint8Array(credRow.public_key as Buffer);
      const verification = await verifyAuthenticationResponse({
        response: authResponse,
        expectedChallenge: challengeData.challenge,
        expectedOrigin,
        expectedRPID: rpID,
        credential: {
          id: String(credRow.id),
          publicKey: pkBytes,
          counter: Number(credRow.counter ?? 0),
          transports: Array.isArray(credRow.transports)
            ? (credRow.transports as AuthenticatorTransport[])
            : undefined,
        },
        requireUserVerification: false,
      });

      if (!verification.verified) {
        return NextResponse.json(
          { error: "Vérification de la clé d'accès refusée." },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      const userId = String(credRow.user_id);
      await pool.query(
        `UPDATE user_passkeys
         SET counter = $1, last_used_at = NOW()
         WHERE id = $2`,
        [verification.authenticationInfo.newCounter, credRow.id]
      );

      const sessionToken = createSessionToken();
      const sessionHash = hashSessionToken(sessionToken);
      const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);

      await pool.query("DELETE FROM user_sessions WHERE expires_at <= NOW()");
      await pool.query(
        `INSERT INTO user_sessions (token, user_id, expires_at) VALUES ($1, $2, $3)`,
        [sessionHash, userId, expires]
      );

      const data = await loadBootstrapData(userId);
      const res = NextResponse.json(data, { headers: NO_STORE_HEADERS });
      res.cookies.set(WEBAUTHN_CHALLENGE_COOKIE, "", {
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
    }

    return NextResponse.json(
      { error: "Action clé d'accès inconnue." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.issues[0]?.message || "Paramètres invalides." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { error: "Impossible de finaliser l'opération avec la clé d'accès." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
