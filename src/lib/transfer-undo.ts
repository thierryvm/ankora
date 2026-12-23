import type { Transaction } from "@/lib/types";

export const UNDO_WINDOW_HOURS = 24;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Longer than a due-date reminder stays on screen, shorter than the gap between two due dates. */
const REPATRIATION_SHOWN_DAYS = 45;

export const UNDO_EXPIRED_MESSAGE =
  "Ce virement date de plus de 24 heures : corrige-le dans Dépenses, « Historique complet des opérations ».";

/** The one rule used by both the server and the buttons. An unknown date cannot be undone. */
export function isWithinUndoWindow(
  createdAt: string | Date | null | undefined,
  now: number = Date.now()
): boolean {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  return Number.isFinite(created) && now - created < UNDO_WINDOW_HOURS * HOUR_MS;
}

/** A session can stay open for weeks: last month's transfer must not hide this month's button. */
export function isTransferStillCurrent(
  key: string,
  tx: Transaction,
  yearMonth: string,
  now: number
): boolean {
  if (key === "savings" || key === "daily") return tx.occurred_on.startsWith(yearMonth);
  return now - new Date(tx.occurred_on).getTime() < REPATRIATION_SHOWN_DAYS * DAY_MS;
}

export const DAILY_TRANSFER_TITLE = "Virement vie courante";

export function findDailyTransfer(
  transactions: Transaction[],
  yearMonth: string
): Transaction | undefined {
  return transactions.find(
    (tx) =>
      tx.kind === "transfer" &&
      tx.occurred_on.startsWith(yearMonth) &&
      tx.title.startsWith(DAILY_TRANSFER_TITLE)
  );
}

/** Address parameters that undo a monthly provision transfer, gauge by gauge. */
export function provisionsUndoQuery(
  fundIds?: string[],
  repatRestores?: Array<{ id: string; amount: number }>
): string {
  const parts = ["undo=1", "unfund=1"];
  // Sent even when empty: no gauge was fed, so none must be lowered.
  if (fundIds) parts.push(`fund_ids=${encodeURIComponent(fundIds.join(","))}`);
  if (repatRestores && repatRestores.length > 0) {
    const pairs = repatRestores.map((entry) => `${entry.id}:${entry.amount}`).join(",");
    parts.push(`repat_restores=${encodeURIComponent(pairs)}`);
  }
  return parts.join("&");
}

/** Address parameters that put back what a repatriation took from its gauge. */
export function repatriationUndoQuery(meta: {
  repatriateProvisionId?: string | null;
  repatriatedDeducted?: number;
}): string {
  if (!meta.repatriateProvisionId || !meta.repatriatedDeducted) return "";
  return `repat_id=${encodeURIComponent(meta.repatriateProvisionId)}&repat_restore=${meta.repatriatedDeducted}`;
}
