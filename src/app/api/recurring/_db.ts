import type { PoolClient } from "pg";
import { round2, todayBrusselsIso, toMonthlyAmount } from "@/lib/budget";
import { addToBalance, applyMovement, RequestRefused } from "@/lib/db-transaction";
import type { Frequency } from "@/lib/types";
import { advanceDueDate, normalizeIsoDate } from "./dates";

export interface RecurringRow {
  id: string;
  title: string;
  kind: string;
  amount: string;
  frequency: Frequency;
  account_id: string | null;
  provision_account_id: string | null;
  provisioned_so_far: string;
  due_day: number;
  next_due_date: string | null;
  category: string | null;
  tax_category: string | null;
  paid_months: string[] | null;
  tracked_only: boolean;
}

/** Locks the row, so that two taps at the same moment run one after the other. */
export async function lockRecurringItem(client: PoolClient, uid: string, id: string) {
  const res = await client.query<RecurringRow>(
    "SELECT * FROM recurring_items WHERE id = $1 AND user_id = $2 FOR UPDATE",
    [id, uid]
  );
  if (!res.rows[0]) throw new RequestRefused(404, "Élément introuvable");
  return res.rows[0];
}

async function findTargetAccount(client: PoolClient, uid: string, accountId: string | null) {
  const res = await client.query<{ id: string; name: string }>(
    accountId
      ? "SELECT id, name FROM accounts WHERE user_id = $1 AND id = $2"
      : "SELECT id, name FROM accounts WHERE user_id = $1 AND role = 'main' AND $2::uuid IS NULL ORDER BY created_at ASC LIMIT 1",
    [uid, accountId]
  );
  return res.rows[0] ?? null;
}

/**
 * Links a transaction that already records this payment (a bank import, for example).
 * A transaction that pays another bill never counts, even with the same amount.
 */
async function linkExistingPayment(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  payment: { kind: string; yearMonth: string; accountId: string | null }
): Promise<boolean> {
  const res = await client.query(
    `UPDATE transactions SET recurring_item_id = $7
     WHERE id = (
       SELECT id FROM transactions
       WHERE user_id = $1 AND kind = $2
         AND TO_CHAR(occurred_on, 'YYYY-MM') = $3
         AND ABS(amount - $4) < 0.01
         AND ($5::uuid IS NULL OR account_id = $5::uuid OR LOWER(title) = LOWER($6))
         AND (
           recurring_item_id = $7
           OR (recurring_item_id IS NULL AND (
             LOWER(title) = LOWER($6)
             OR (COALESCE(notes, '') NOT LIKE 'Pointage %' AND COALESCE(notes, '') NOT IN ('Paiement échéance lissée', 'Mensualité enregistrée depuis Ankora'))
           ))
         )
       ORDER BY (recurring_item_id = $7) DESC NULLS LAST, (LOWER(title) = LOWER($6)) DESC, created_at ASC
       LIMIT 1
     )`,
    [
      uid,
      payment.kind,
      payment.yearMonth,
      round2(Number(item.amount)),
      payment.accountId,
      item.title,
      item.id,
    ]
  );
  return res.rowCount === 1;
}

export async function toggleMonthPaid(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  input: { yearMonth: string; syncBalance: boolean; paid?: boolean }
) {
  const { yearMonth } = input;
  const current = item.paid_months ?? [];
  const wasPaid = current.includes(yearMonth);
  const paid = input.paid ?? !wasPaid;
  const amount = round2(Number(item.amount));
  const meta = {
    type: "toggle_month_paid" as const,
    title: item.title,
    amount,
    paid,
    balanceSynced: false,
    alreadyInTransactions: false,
    accountName: null as string | null,
  };
  if (paid === wasPaid) return meta;

  await client.query("UPDATE recurring_items SET paid_months = $1 WHERE id = $2 AND user_id = $3", [
    paid ? [...current, yearMonth] : current.filter((m) => m !== yearMonth),
    item.id,
    uid,
  ]);
  // Someone else pays a tracked loan: ticking it never moves the user's money.
  if (item.tracked_only) return meta;
  if (!input.syncBalance || amount <= 0 || !["fixed_bill", "income"].includes(item.kind))
    return meta;

  const kind = item.kind === "income" ? "income" : "expense";
  const note =
    kind === "income"
      ? `Pointage rentrée · ${yearMonth}`
      : `Pointage facture mensuelle · ${yearMonth}`;
  const account = await findTargetAccount(client, uid, item.account_id);
  meta.accountName = account?.name ?? null;

  if (!paid) {
    meta.balanceSynced = await removeBillPayment(client, uid, item, { note, amount, yearMonth });
    return meta;
  }
  const accountId = account?.id ?? null;
  if (await linkExistingPayment(client, uid, item, { kind, yearMonth, accountId })) {
    meta.alreadyInTransactions = true;
    return meta;
  }
  if (!accountId) return meta;

  const today = todayBrusselsIso();
  const dueDay = String(Math.min(28, Math.max(1, Number(item.due_day) || 1))).padStart(2, "0");
  await client.query(
    `INSERT INTO transactions (user_id, title, amount, kind, account_id, category, tax_category, occurred_on, notes, recurring_item_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      uid,
      item.title,
      amount,
      kind,
      accountId,
      item.category || "Facture",
      item.tax_category,
      today.startsWith(yearMonth) ? today : `${yearMonth}-${dueDay}`,
      note,
      item.id,
    ]
  );
  await applyMovement(client, uid, { kind, amount, account_id: accountId, to_account_id: null }, 1);
  meta.balanceSynced = true;
  return meta;
}

/** Removes only what ticking the bill had written; an imported transaction is just unlinked. */
async function removeBillPayment(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  payment: { note: string; amount: number; yearMonth: string }
): Promise<boolean> {
  const res = await client.query(
    `DELETE FROM transactions
     WHERE id = (
       SELECT id FROM transactions
       WHERE user_id = $1 AND notes = $2
         AND (recurring_item_id = $5
              OR (recurring_item_id IS NULL AND LOWER(title) = LOWER($3) AND ABS(amount - $4) < 0.01))
       ORDER BY (recurring_item_id = $5) DESC NULLS LAST, created_at DESC LIMIT 1
     )
     RETURNING kind, amount, account_id, to_account_id, balance_applied`,
    [uid, payment.note, item.title, payment.amount, item.id]
  );
  const removed = res.rows[0];
  if (removed?.balance_applied) {
    await applyMovement(client, uid, { ...removed, amount: Number(removed.amount) }, -1);
  }
  await client.query(
    `UPDATE transactions SET recurring_item_id = NULL
     WHERE user_id = $1 AND recurring_item_id = $2 AND TO_CHAR(occurred_on, 'YYYY-MM') = $3`,
    [uid, item.id, payment.yearMonth]
  );
  return Boolean(removed);
}

export async function changeMonthlyFund(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  direction: 1 | -1
): Promise<void> {
  const amount = Number(item.amount);
  const next =
    Number(item.provisioned_so_far) + direction * toMonthlyAmount(amount, item.frequency);
  await client.query(
    "UPDATE recurring_items SET provisioned_so_far = $1 WHERE id = $2 AND user_id = $3",
    [round2(Math.min(amount, Math.max(0, next))), item.id, uid]
  );
}

export async function markPaid(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  expectedDueDate: string | null | undefined
) {
  const previousDueDate = normalizeIsoDate(item.next_due_date);
  // The app sends the due date it was showing: if it moved on, this payment is already saved.
  if (expectedDueDate !== undefined && normalizeIsoDate(expectedDueDate) !== previousDueDate) {
    return null;
  }
  const accountId = item.account_id ?? item.provision_account_id;
  await client.query(
    "UPDATE recurring_items SET provisioned_so_far = 0, next_due_date = $1 WHERE id = $2 AND user_id = $3",
    [advanceDueDate(previousDueDate, item.frequency), item.id, uid]
  );
  await addToBalance(client, uid, accountId, -Number(item.amount));
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO transactions (user_id, title, amount, kind, account_id, category, tax_category, occurred_on, notes, recurring_item_id)
     VALUES ($1, $2, $3, 'expense', $4, $5, $6, $7, 'Paiement échéance lissée', $8)
     RETURNING id`,
    [
      uid,
      item.title,
      Number(item.amount),
      accountId,
      item.category,
      item.tax_category,
      todayBrusselsIso(),
      item.id,
    ]
  );
  return {
    type: "mark_paid" as const,
    itemId: item.id,
    title: item.title,
    previousProvisioned: Number(item.provisioned_so_far),
    previousDueDate,
    createdTransactionId: inserted.rows[0]?.id ?? null,
  };
}

export async function undoMarkPaid(
  client: PoolClient,
  uid: string,
  item: RecurringRow,
  input: { provisioned?: number; dueDate?: string | null; transactionId?: string | null }
): Promise<void> {
  await client.query(
    "UPDATE recurring_items SET provisioned_so_far = $1, next_due_date = $2 WHERE id = $3 AND user_id = $4",
    [input.provisioned ?? 0, normalizeIsoDate(input.dueDate), item.id, uid]
  );
  if (!input.transactionId) {
    await addToBalance(
      client,
      uid,
      item.account_id ?? item.provision_account_id,
      Number(item.amount)
    );
    return;
  }
  // Money comes back only with the transaction itself, so undoing twice refunds once.
  const removed = await client.query(
    `DELETE FROM transactions WHERE id = $1 AND user_id = $2
     RETURNING kind, amount, account_id, to_account_id, balance_applied`,
    [input.transactionId, uid]
  );
  const tx = removed.rows[0];
  if (tx?.balance_applied) {
    await applyMovement(client, uid, { ...tx, amount: Number(tx.amount) }, -1);
  }
}
