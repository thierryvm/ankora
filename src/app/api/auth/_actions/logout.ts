import { NextResponse } from "next/server";
import { getSessionCookie, SESSION_COOKIE_NAME } from "@/lib/auth";
import { hashSessionToken } from "@/lib/crypto";
import { getPool, isDatabaseReady } from "@/lib/db";
import { LogoutSchema } from "./schemas";
import { isSecureRequest } from "./shared";

export async function logout(request: Request, raw: unknown): Promise<NextResponse> {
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
