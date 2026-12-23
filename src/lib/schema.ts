import { createHash } from "crypto";
import type { Pool, PoolClient } from "pg";
import { SCHEMA_SQL } from "@/lib/schema-sql";

const SCHEMA_VERSION = createHash("sha256").update(SCHEMA_SQL).digest("hex").slice(0, 16);
/** Any fixed number: servers that start together take turns on it. */
const MIGRATION_LOCK = 726_572_001;

const OWNED_TABLES = [
  "accounts",
  "recurring_items",
  "commitments",
  "commitment_phases",
  "transactions",
  "category_budgets",
  "savings_goals",
] as const;

async function readVersion(db: Pool | PoolClient): Promise<string | null> {
  const table = await db.query("SELECT to_regclass('schema_state') AS name");
  if (!table.rows[0]?.name) return null;
  const state = await db.query("SELECT version FROM schema_state");
  return state.rows[0]?.version ?? null;
}

/** Rows written before accounts existed belong to the first user. */
async function adoptOwnerlessRows(client: PoolClient): Promise<void> {
  const owner = await client.query<{ id: string }>(
    "SELECT id FROM users ORDER BY is_admin DESC, created_at ASC LIMIT 1"
  );
  const ownerId = owner.rows[0]?.id;
  if (!ownerId) return;
  // One settings row per user: adopt the ownerless one only if the owner has none yet.
  await client.query(
    `UPDATE app_settings SET user_id = $1
     WHERE ctid = (SELECT ctid FROM app_settings WHERE user_id IS NULL LIMIT 1)
       AND NOT EXISTS (SELECT 1 FROM app_settings WHERE user_id = $1)`,
    [ownerId]
  );
  for (const table of OWNED_TABLES) {
    await client.query(`UPDATE ${table} SET user_id = $1 WHERE user_id IS NULL`, [ownerId]);
  }
}

/** Brings the database up to date in one transaction, once per version of the schema. */
export async function migrateSchema(pool: Pool): Promise<void> {
  if ((await readVersion(pool)) === SCHEMA_VERSION) return;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK]);
    if ((await readVersion(client)) !== SCHEMA_VERSION) {
      await client.query(SCHEMA_SQL);
      await adoptOwnerlessRows(client);
      await client.query("TRUNCATE schema_state");
      await client.query("INSERT INTO schema_state (version) VALUES ($1)", [SCHEMA_VERSION]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
