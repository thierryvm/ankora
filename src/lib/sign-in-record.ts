import type { PoolClient } from "pg";

/**
 * Erases what Supabase Auth keeps about a person: the sign-in record made by a Google login or
 * by a V1 account, and the V1 data that hangs from it.
 *
 * Only a verified address proves whose record it is. Without that proof nothing is touched:
 * anyone can type someone else's address when they sign up.
 */
export async function eraseSignInRecord(client: PoolClient, userId: string): Promise<void> {
  const table = await client.query<{ name: string | null }>(
    "SELECT to_regclass('auth.users')::text AS name"
  );
  if (!table.rows[0]?.name) return; // Local database: no Supabase Auth.
  await client.query(
    `DELETE FROM auth.users
     WHERE LOWER(email) = (SELECT LOWER(email) FROM users WHERE id = $1 AND email_verified)`,
    [userId]
  );
}
