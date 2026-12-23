import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getAuthenticatedUser, getMemoryStore, getPool, isDatabaseReady } from "@/lib/db";
import { requireConfirmedIdentity } from "@/lib/identity";
import { eraseSignInRecord } from "@/lib/sign-in-record";
import { DeleteAccountSchema } from "./schemas";
import { isSecureRequest, NO_STORE_HEADERS } from "./shared";

export async function deleteAccount(request: Request, raw: unknown): Promise<NextResponse> {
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
      await eraseSignInRecord(client, currentUser.id);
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
