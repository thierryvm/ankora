import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";

const ENC_PREFIX = "enc:v1:";
let warnedFallback = false;

function getEncryptionKey(): Buffer {
  // En production, définir impérativement ANKORA_ENCRYPTION_KEY (32+ octets aléatoires dans Vercel / serveur)
  const explicitKey =
    process.env.ANKORA_ENCRYPTION_KEY?.trim() ||
    process.env.ANKORA_FIELD_ENCRYPTION_KEY?.trim();

  if (explicitKey) {
    return createHash("sha256").update(explicitKey).digest();
  }

  const dbSecret = process.env.DATABASE_URL?.trim();
  if (dbSecret) {
    if (process.env.NODE_ENV === "production" && !warnedFallback) {
      warnedFallback = true;
      console.warn(
        "[Ankora Security] ANKORA_ENCRYPTION_KEY non définie : repli temporaire sur DATABASE_URL. Configurez ANKORA_ENCRYPTION_KEY dans Vercel."
      );
    }
    return createHash("sha256").update(dbSecret).digest();
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "ANKORA_ENCRYPTION_KEY manquante en production : chiffrement AES-256 refusé."
    );
  }

  return createHash("sha256")
    .update("ankora-local-dev-key-change-in-production")
    .digest();
}

/**
 * Chiffre une donnée sensible (ex. IBAN) au repos avec AES-256-GCM (IV aléatoire + tag d'authenticité).
 */
export function encryptSensitiveField(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) return "";
  if (clean.startsWith(ENC_PREFIX)) return clean;

  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

/**
 * Déchiffre une donnée protégée par encryptSensitiveField.
 * Tolère les anciennes valeurs en clair pendant la transition locale.
 */
export function decryptSensitiveField(stored: string | null | undefined): string {
  if (!stored) return "";
  if (!stored.startsWith(ENC_PREFIX)) return stored;

  try {
    const body = stored.slice(ENC_PREFIX.length);
    const [ivB64, tagB64, dataB64] = body.split(":");
    if (!ivB64 || !tagB64 || !dataB64) return "";
    const key = getEncryptionKey();
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

/**
 * Hache un token de session avant stockage en base (SHA-256) afin qu'une fuite de table
 * ne permette jamais de détourner les sessions actives.
 */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
