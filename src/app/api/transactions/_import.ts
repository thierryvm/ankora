import type { PoolClient } from "pg";
import { applyMovement, RequestRefused } from "@/lib/db-transaction";
import { planStatementImport, type StatementItem } from "@/lib/statement-import";

interface StatementImport {
  account_id?: string | null;
  update_balance: boolean;
  source: "csv" | "pdf";
  items: StatementItem[];
}

export async function importStatement(client: PoolClient, uid: string, bulk: StatementImport) {
  const accountId = bulk.account_id ?? null;
  if (accountId) {
    // The lock makes two imports into the same account run one after the other.
    const owned = await client.query(
      "SELECT id FROM accounts WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [accountId, uid]
    );
    if (owned.rows.length === 0) throw new RequestRefused(404, "Compte cible introuvable.");
  }
  const cash = await client.query<{ id: string }>(
    "SELECT id FROM accounts WHERE user_id = $1 AND role = 'cash' ORDER BY created_at ASC LIMIT 1",
    [uid]
  );
  const cashAccountId = cash.rows[0]?.id ?? null;
  const existing = await client.query(
    `SELECT account_id, occurred_on, amount, kind, title FROM transactions
     WHERE user_id = $1 AND account_id IS NOT DISTINCT FROM $2::uuid`,
    [uid, accountId]
  );
  const { planned, skippedDuplicates } = planStatementImport(
    bulk.items,
    existing.rows.map((row) => ({
      ...row,
      occurred_on: String(row.occurred_on).slice(0, 10),
      amount: Number(row.amount),
    })),
    { accountId, hasCashAccount: Boolean(cashAccountId) && accountId !== cashAccountId }
  );

  const note = bulk.source === "pdf" ? "Import relevé PDF" : "Import relevé CSV";
  for (const tx of planned) {
    const toAccountId = tx.isCashWithdrawal ? cashAccountId : null;
    await client.query(
      `INSERT INTO transactions (user_id, title, amount, kind, account_id, to_account_id, category, tax_year, occurred_on, notes, balance_applied)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        uid,
        tx.title,
        tx.amount,
        tx.kind,
        accountId,
        toAccountId,
        tx.category,
        Number(tx.occurred_on.slice(0, 4)),
        tx.occurred_on,
        tx.isCashWithdrawal ? `${note} · transféré vers Portefeuille Espèces` : note,
        bulk.update_balance,
      ]
    );
    if (accountId && bulk.update_balance) {
      await applyMovement(
        client,
        uid,
        { ...tx, account_id: accountId, to_account_id: toAccountId },
        1
      );
    }
  }
  return { importedCount: planned.length, skippedDuplicates };
}
