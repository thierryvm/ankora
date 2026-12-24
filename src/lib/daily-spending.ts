import { classifyTransactionOrigin, type OriginContext } from "./budget";
import { findRefundCategory } from "./refunds";
import { detectSmartCategory } from "./smart-categories";
import type { BootstrapPayload, Transaction } from "./types";

/** Used when nothing says which purchase was paid back. */
export const REFUND_CATEGORY = "Remboursements";

/** What an operation adds to daily spending: a purchase adds, a refund takes away. */
export function dailySpendingAmount(tx: Transaction, context: OriginContext): number {
  const origin = classifyTransactionOrigin(tx, context);
  if (origin === "daily_expense") return tx.amount;
  return origin === "refund" ? -tx.amount : 0;
}

/** Category an operation counts in; a refund goes back to the one of its purchase. */
export function dailySpendingCategory(
  tx: Transaction,
  data: Pick<BootstrapPayload, "transactions">
): string {
  if (tx.kind !== "income") return tx.category;
  return findRefundCategory(tx, data) ?? detectSmartCategory(tx.title)?.id ?? REFUND_CATEGORY;
}
