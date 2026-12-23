import { NextResponse } from "next/server";
import { z } from "zod";
import { isThrottled } from "@/lib/auth-throttle";
import { decryptSensitiveField, encryptSensitiveField } from "@/lib/crypto";
import { ensureFeatureTables, getPool, loadBootstrapData, requireApiUser } from "@/lib/db";
import {
  buildOtpauthUri,
  consumeBackupCode,
  formatManualKey,
  generateBackupCodes,
  generateTotpQrDataUrl,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/totp";
import { requireConfirmedIdentity } from "@/lib/identity";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

const TWO_FA_WINDOW_MS = 10 * 60 * 1000;
const MAX_TWO_FA_ATTEMPTS = 12;

const ActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("setup"), current_password: z.string().max(200).optional() }),
  z.object({
    action: z.literal("confirm"),
    code: z.string().min(6, "Saisissez le code à 6 chiffres").max(16),
  }),
  z.object({
    action: z.literal("disable"),
    code: z.string().min(6, "Saisissez votre code de vérification").max(32),
  }),
  z.object({
    action: z.literal("regenerate_backup_codes"),
    code: z.string().min(6, "Saisissez le code à 6 chiffres").max(16),
  }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireApiUser();
    if (!auth.ok) return auth.response;

    if (!auth.isDb) {
      return NextResponse.json(
        { error: "La double authentification nécessite la base de données active." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    await ensureFeatureTables();
    if (await isThrottled(`2fa-settings:${auth.user.id}`, MAX_TWO_FA_ATTEMPTS, TWO_FA_WINDOW_MS)) {
      return NextResponse.json(
        { error: "Trop de tentatives. Patientez quelques minutes avant de réessayer." },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const raw = await request.json();
    const body = ActionSchema.parse(raw);
    const pool = getPool();

    if ((body.action === "setup" || body.action === "confirm") && auth.user.mfa_enabled) {
      return NextResponse.json(
        { error: "La 2FA est déjà active. Désactive-la d'abord avec un code valide." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === "setup") {
      const refused = await requireConfirmedIdentity(auth.user.id, body.current_password);
      if (refused) return refused;
      const secret = generateTotpSecret();
      const encryptedPending = encryptSensitiveField(secret);
      const otpauthUri = buildOtpauthUri(auth.user.email, secret, "Ankora");
      const qrDataUrl = await generateTotpQrDataUrl(otpauthUri);

      await pool.query(
        `UPDATE users
         SET totp_pending_secret_encrypted = $1
         WHERE id = $2`,
        [encryptedPending, auth.user.id]
      );

      return NextResponse.json(
        {
          qrDataUrl,
          manualKey: formatManualKey(secret),
          secret,
          otpauthUri,
          issuer: "Ankora",
          account: auth.user.email,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === "confirm") {
      const uRes = await pool.query(
        `SELECT totp_pending_secret_encrypted FROM users WHERE id = $1 LIMIT 1`,
        [auth.user.id]
      );
      const encryptedPending = uRes.rows[0]?.totp_pending_secret_encrypted as string | null;
      if (!encryptedPending) {
        return NextResponse.json(
          { error: "Aucune configuration 2FA en cours. Relancez la génération du QR code." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const secret = decryptSensitiveField(encryptedPending);
      if (!secret) {
        return NextResponse.json(
          { error: "Clé temporaire illisible. Relancez la configuration 2FA." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const check = verifyTotpCode(secret, body.code);
      if (!check.ok) {
        return NextResponse.json(
          {
            error:
              "Code à 6 chiffres incorrect ou expiré. Vérifiez l'heure de votre téléphone et saisissez le code actuel.",
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const { plainCodes, hashedCodes } = generateBackupCodes(8);

      await pool.query(
        `UPDATE users
         SET totp_secret_encrypted = $1,
             totp_pending_secret_encrypted = NULL,
             mfa_enabled = TRUE,
             totp_verified_at = NOW(),
             totp_last_used_step = NULL,
             totp_backup_codes = $2::jsonb
         WHERE id = $3`,
        [encryptedPending, JSON.stringify(hashedCodes), auth.user.id]
      );

      const bootstrap = await loadBootstrapData(auth.user.id);
      return NextResponse.json(
        {
          ok: true,
          backupCodes: plainCodes,
          bootstrap,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (body.action === "disable") {
      const uRes = await pool.query(
        `SELECT mfa_enabled, totp_secret_encrypted, totp_last_used_step, totp_backup_codes
         FROM users WHERE id = $1 LIMIT 1`,
        [auth.user.id]
      );
      const row = uRes.rows[0];
      if (!row?.mfa_enabled || !row?.totp_secret_encrypted) {
        return NextResponse.json(
          { error: "La double authentification n'est pas active sur ce compte." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const secret = decryptSensitiveField(row.totp_secret_encrypted as string);
      const lastStep =
        row.totp_last_used_step !== null && row.totp_last_used_step !== undefined
          ? Number(row.totp_last_used_step)
          : null;
      const storedBackups: string[] = Array.isArray(row.totp_backup_codes)
        ? row.totp_backup_codes
        : [];

      const totpCheck = secret ? verifyTotpCode(secret, body.code, lastStep) : { ok: false as const };
      const backupCheck = totpCheck.ok
        ? { ok: false as const }
        : consumeBackupCode(body.code, storedBackups);

      if (!totpCheck.ok && !backupCheck.ok) {
        return NextResponse.json(
          {
            error:
              "Code invalide. Saisissez le code à 6 chiffres de votre application ou un code de secours.",
          },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      await pool.query(
        `UPDATE users
         SET mfa_enabled = FALSE,
             totp_secret_encrypted = NULL,
             totp_pending_secret_encrypted = NULL,
             totp_verified_at = NULL,
             totp_last_used_step = NULL,
             totp_backup_codes = '[]'::jsonb
         WHERE id = $1`,
        [auth.user.id]
      );

      const bootstrap = await loadBootstrapData(auth.user.id);
      return NextResponse.json({ ok: true, bootstrap }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === "regenerate_backup_codes") {
      const uRes = await pool.query(
        `SELECT mfa_enabled, totp_secret_encrypted, totp_last_used_step
         FROM users WHERE id = $1 LIMIT 1`,
        [auth.user.id]
      );
      const row = uRes.rows[0];
      if (!row?.mfa_enabled || !row?.totp_secret_encrypted) {
        return NextResponse.json(
          { error: "Activez d'abord la double authentification." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const secret = decryptSensitiveField(row.totp_secret_encrypted as string);
      const lastStep =
        row.totp_last_used_step !== null && row.totp_last_used_step !== undefined
          ? Number(row.totp_last_used_step)
          : null;
      const totpCheck = secret ? verifyTotpCode(secret, body.code, lastStep) : { ok: false as const };

      if (!totpCheck.ok) {
        return NextResponse.json(
          { error: "Code à 6 chiffres incorrect ou déjà utilisé." },
          { status: 401, headers: NO_STORE_HEADERS }
        );
      }

      const { plainCodes, hashedCodes } = generateBackupCodes(8);
      await pool.query(
        `UPDATE users
         SET totp_last_used_step = $1,
             totp_backup_codes = $2::jsonb
         WHERE id = $3`,
        [totpCheck.step, JSON.stringify(hashedCodes), auth.user.id]
      );

      const bootstrap = await loadBootstrapData(auth.user.id);
      return NextResponse.json(
        { ok: true, backupCodes: plainCodes, bootstrap },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { error: "Action 2FA inconnue." },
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
      { error: "Erreur lors de la configuration de la double authentification." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
