import type { BootstrapPayload, RecurringItem, Transaction } from "./types";

const REFUND_RE = /\b(rembours(?:ement|ements|[eé]e?s?)|refunds?)(?![a-zà-ÿ])/i;
/** Money back on a debt or on taxes was never daily spending. */
const NOT_SPENDING_RE = /cr[eé]dit|pr[eê]t|emprunt|imp[oô]t|taxe|pr[eé]compte|\bspf\b|finances/i;

/** Money received back for a daily purchase; it lowers spending instead of being an income. */
export function isRefund(
  tx: Pick<Transaction, "title" | "category" | "amount" | "kind">,
  recurringItems: RecurringItem[]
): boolean {
  if (tx.kind !== "income") return false;
  const text = `${tx.title} ${tx.category}`;
  if (!REFUND_RE.test(text) || NOT_SPENDING_RE.test(text)) return false;
  const title = tx.title.trim().toLowerCase();
  return !recurringItems.some((item) => {
    // A regular income, or someone paying back one of the bills, is not a refund.
    if (item.kind === "income") {
      const known = item.title.trim().toLowerCase();
      return known.length >= 3 && title.startsWith(known);
    }
    // Someone giving back a loan followed here often rounds the amount.
    return Math.abs(item.amount - tx.amount) < (item.tracked_only ? 1 : 0.01);
  });
}

const simplify = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Category of the purchase paid back: the one of the last purchase named in the refund. */
export function findRefundCategory(
  refund: Pick<Transaction, "title" | "occurred_on">,
  { transactions }: Pick<BootstrapPayload, "transactions">
): string | null {
  const title = ` ${simplify(refund.title)} `;
  const purchase = transactions
    .filter((tx) => {
      const name = simplify(tx.title);
      return (
        tx.kind === "expense" &&
        tx.occurred_on <= refund.occurred_on &&
        name.length >= 3 &&
        title.includes(` ${name} `)
      );
    })
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))[0];
  return purchase?.category ?? null;
}
