import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { getPool, safeApiErrorMessage } from "@/lib/db";

const REQUEST_ID_RE = /^[\w-]{8,64}$/;
/** Longer than any phone is likely to stay offline with operations waiting. */
const REQUEST_LOG_DAYS = 90;

/** Raised inside a transaction to roll everything back and answer with this status. */
export class RequestRefused extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export function apiErrorResponse(err: unknown, fallback: string): NextResponse {
  if (err instanceof RequestRefused) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  return NextResponse.json({ error: safeApiErrorMessage(err, fallback) }, { status: 400 });
}

/** Records the request id. Returns false when this exact request was already saved. */
async function claimRequest(client: PoolClient, userId: string, requestId: string) {
  await client.query(
    `DELETE FROM request_log
     WHERE user_id = $1 AND created_at < NOW() - ($2::int * INTERVAL '1 day')`,
    [userId, REQUEST_LOG_DAYS]
  );
  const claimed = await client.query(
    "INSERT INTO request_log (user_id, request_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
    [userId, requestId]
  );
  return claimed.rowCount === 1;
}

/**
 * Runs the work of one request in a single transaction, at most once per
 * Idempotency-Key: a request sent again after a network cut is not counted twice.
 * Returns null when the request had already been saved.
 */
export async function runOnce<T>(
  request: Request,
  userId: string,
  work: (client: PoolClient) => Promise<T>
): Promise<T | null> {
  const requestId = request.headers.get("idempotency-key");
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    if (requestId && REQUEST_ID_RE.test(requestId)) {
      if (!(await claimRequest(client, userId, requestId))) {
        await client.query("ROLLBACK");
        return null;
      }
    }
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function addToBalance(
  client: PoolClient,
  userId: string,
  accountId: string | null,
  delta: number
): Promise<void> {
  if (!accountId || delta === 0) return;
  await client.query("UPDATE accounts SET balance = balance + $1 WHERE id = $2 AND user_id = $3", [
    delta,
    accountId,
    userId,
  ]);
}

export interface MoneyMovement {
  kind: string;
  amount: number;
  account_id: string | null;
  to_account_id: string | null;
}

/** Applies a transaction to the balances (direction 1) or takes it back (direction -1). */
export async function applyMovement(
  client: PoolClient,
  userId: string,
  tx: MoneyMovement,
  direction: 1 | -1
): Promise<void> {
  const signed = tx.kind === "income" ? tx.amount : -tx.amount;
  await addToBalance(client, userId, tx.account_id, direction * signed);
  if (tx.kind === "transfer") {
    await addToBalance(client, userId, tx.to_account_id, direction * tx.amount);
  }
}
