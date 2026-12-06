import { createHash, randomBytes } from "crypto";
import { NextResponse, type NextRequest } from "next/server";

export const GOOGLE_PKCE_COOKIE = "ankora_google_pkce";

function getPublicOrigin(request: NextRequest): string {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request);
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(new URL("/?auth_error=google_unavailable", origin));
  }

  // PKCE S256 (RFC 7636) : code_verifier 256 bits aléatoires en cookie HttpOnly
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const callbackUrl = `${origin}/auth/callback`;

  const authorizeUrl = new URL(`${supabaseUrl}/auth/v1/authorize`);
  authorizeUrl.searchParams.set("provider", "google");
  authorizeUrl.searchParams.set("redirect_to", callbackUrl);
  authorizeUrl.searchParams.set("code_challenge", codeChallenge);
  authorizeUrl.searchParams.set("code_challenge_method", "s256");

  const isHttps = origin.startsWith("https://");
  const res = NextResponse.redirect(authorizeUrl.toString());
  res.headers.set("Cache-Control", "no-store, max-age=0");
  res.cookies.set(GOOGLE_PKCE_COOKIE, codeVerifier, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 600, // 10 minutes
  });
  return res;
}
