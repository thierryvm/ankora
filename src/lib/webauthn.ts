import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function getSigningKey(): Buffer {
  const base =
    process.env.ANKORA_SESSION_SECRET ||
    process.env.ANKORA_ENCRYPTION_KEY ||
    process.env.DATABASE_URL ||
    "ankora-local-dev-webauthn-key";
  return createHash("sha256").update(`ankora:webauthn:v1:${base}`).digest();
}

export interface SignedWebAuthnChallenge {
  challenge: string;
  purpose: "register" | "login";
  uid?: string;
  exp: number;
}

export function signWebAuthnChallenge(payload: Omit<SignedWebAuthnChallenge, "exp">): string {
  const full: SignedWebAuthnChallenge = {
    ...payload,
    exp: Date.now() + WEBAUTHN_CHALLENGE_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(full), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningKey()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function verifyWebAuthnChallengeCookie(
  token: string | undefined,
  expectedPurpose: "register" | "login",
  expectedUid?: string
): SignedWebAuthnChallenge | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  const expectedSig = createHmac("sha256", getSigningKey()).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, "base64url").toString("utf8")
    ) as SignedWebAuthnChallenge;
    if (!parsed.challenge || parsed.purpose !== expectedPurpose) return null;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    if (expectedUid && parsed.uid !== expectedUid) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function resolveWebAuthnRp(request: NextRequest): {
  rpName: string;
  rpID: string;
  expectedOrigin: string | string[];
  isHttps: boolean;
} {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const origin =
    forwardedProto && forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : request.nextUrl.origin;

  const parsed = new URL(origin);
  const hostname = parsed.hostname.toLowerCase();
  const isHttps = parsed.protocol === "https:";

  if (hostname === "ankora.be" || hostname === "www.ankora.be") {
    return {
      rpName: "Ankora",
      rpID: "ankora.be",
      expectedOrigin: ["https://ankora.be", "https://www.ankora.be"],
      isHttps: true,
    };
  }

  return {
    rpName: "Ankora",
    rpID: hostname,
    expectedOrigin: origin,
    isHttps,
  };
}
