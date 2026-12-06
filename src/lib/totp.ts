import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Sans 0/O/1/I/L
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error("Clé secrète Base32 invalide");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/**
 * Génère un secret TOTP RFC 6238 de 160 bits encodé en Base32 (32 caractères).
 */
export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

/**
 * Formate une clé Base32 en groupes de 4 caractères lisibles pour saisie manuelle sans scanner.
 */
export function formatManualKey(secret: string): string {
  const clean = secret.toUpperCase().replace(/\s+/g, "");
  return clean.replace(/(.{4})(?=.)/g, "$1 ");
}

/**
 * Construit l'URI standard otpauth:// compatible Dashlane, Apple Mots de passe,
 * Google Authenticator, Authy et 1Password.
 */
export function buildOtpauthUri(email: string, secret: string, issuer = "Ankora"): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(email.trim().toLowerCase())}`;
  const params = new URLSearchParams({
    secret: secret.toUpperCase().replace(/\s+/g, ""),
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/**
 * Génère le QR code 100 % localement côté serveur (aucun appel réseau externe, aucune fuite du secret).
 */
export async function generateTotpQrDataUrl(otpauthUri: string): Promise<string> {
  return QRCode.toDataURL(otpauthUri, {
    width: 224,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#090d16",
      light: "#ffffff",
    },
  });
}

/**
 * Calcule le code TOTP 6 chiffres RFC 6238 / RFC 4226 pour un créneau donné.
 */
export function computeTotpAtStep(secret: string, step: number): string {
  const key = decodeBase32(secret);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

/**
 * Vérifie un code TOTP 6 chiffres avec tolérance de ±2 fenêtres de 30s (±60s de dérive d'horloge)
 * et protection anti-rejeu sur le créneau exact déjà consommé (lastUsedStep).
 */
export function verifyTotpCode(
  secret: string,
  rawCode: string,
  lastUsedStep?: number | null,
  nowMs = Date.now()
): { ok: true; step: number } | { ok: false } {
  const code = rawCode.replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(code)) return { ok: false };

  const currentStep = Math.floor(nowMs / 1000 / TOTP_PERIOD_SECONDS);
  const providedBuf = Buffer.from(code, "utf8");

  for (const drift of [0, -1, 1, -2, 2]) {
    const step = currentStep + drift;
    if (step < 0) continue;
    const expected = computeTotpAtStep(secret, step);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf)) {
      if (typeof lastUsedStep === "number" && Number.isFinite(lastUsedStep) && step === lastUsedStep) {
        return { ok: false };
      }
      return { ok: true, step };
    }
  }
  return { ok: false };
}

function hashBackupCode(normalizedCode: string, salt?: string): string {
  const s = salt ?? randomBytes(16).toString("hex");
  const digest = createHash("sha256").update(`${s}:${normalizedCode}`).digest("hex");
  return `${s}:${digest}`;
}

function normalizeBackupCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/**
 * Génère 8 codes de secours à usage unique (format XXXX-XXXX) et leurs empreintes salées SHA-256.
 */
export function generateBackupCodes(count = 8): { plainCodes: string[]; hashedCodes: string[] } {
  const plainCodes: string[] = [];
  const hashedCodes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = randomBytes(8);
    let raw = "";
    for (let j = 0; j < 8; j++) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(hashBackupCode(raw));
  }
  return { plainCodes, hashedCodes };
}

/**
 * Vérifie un code de secours en temps constant et retourne la liste restante sans le code consommé.
 */
export function consumeBackupCode(
  rawCode: string,
  storedHashes: string[]
): { ok: true; remainingHashes: string[] } | { ok: false } {
  const normalized = normalizeBackupCode(rawCode);
  if (normalized.length < 8) return { ok: false };

  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i++) {
    const entry = storedHashes[i];
    if (typeof entry !== "string") continue;
    const parts = entry.split(":");
    if (parts.length !== 2) continue;
    const [salt, expectedHex] = parts;
    const candidateHex = hashBackupCode(normalized, salt).split(":")[1];
    const a = Buffer.from(expectedHex, "hex");
    const b = Buffer.from(candidateHex, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) return { ok: false };
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { ok: true, remainingHashes };
}

function getChallengeSigningKey(): Buffer {
  const base =
    process.env.ANKORA_SESSION_SECRET ||
    process.env.ANKORA_ENCRYPTION_KEY ||
    process.env.DATABASE_URL ||
    "ankora-local-dev-2fa-signing-key";
  return createHash("sha256").update(`ankora:2fa-challenge:v1:${base}`).digest();
}

export interface TwoFactorChallengePayload {
  uid: string;
  email: string;
  exp: number;
  jti: string;
}

/**
 * Crée un jeton temporaire signé (HMAC-SHA256, valable 5 min) prouvant que le mot de passe
 * a bien été validé et qu'il ne manque plus que le code 2FA.
 */
export function create2faChallengeToken(userId: string, email: string): string {
  const payload: TwoFactorChallengePayload = {
    uid: userId,
    email: email.trim().toLowerCase(),
    exp: Date.now() + CHALLENGE_TTL_MS,
    jti: randomBytes(12).toString("hex"),
  };
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getChallengeSigningKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verify2faChallengeToken(token: string): TwoFactorChallengePayload | null {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = createHmac("sha256", getChallengeSigningKey()).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TwoFactorChallengePayload;
    if (!parsed.uid || !parsed.email || !parsed.jti || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
