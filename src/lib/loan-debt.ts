import { getLocalYearMonth, round2 } from "./budget";
import { findDoubleDebts } from "./double-debt";
import type { BootstrapPayload, RecurringItem } from "./types";

export const LOAN_RE = /\b(cr[eé]dits?|pr[eê]ts?|emprunts?|leasing|financement|loan)(?![a-zà-ÿ])/i;

export interface LoanDebt {
  /** Instalments still to pay on the loans entered as monthly bills. */
  remaining: number;
  /** A bill looks like a loan, but nothing says when it ends. */
  undated: boolean;
}

/** Monthly payments left on a loan, this month included unless it is already ticked. */
export function countInstalmentsLeft(
  bill: Pick<RecurringItem, "loan_end_month" | "paid_months">,
  currentYm: string
): number {
  if (!bill.loan_end_month || bill.loan_end_month < currentYm) return 0;
  const index = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7));
  const months = index(bill.loan_end_month) - index(currentYm) + 1;
  const paidAhead = new Set(
    bill.paid_months.filter((ym) => ym >= currentYm && ym <= bill.loan_end_month!)
  );
  return Math.max(0, months - paidAhead.size);
}

/** Active bills, without the ones that are also a commitment: those are already counted there. */
function listOwnBills({
  recurringItems,
  commitments,
}: Pick<BootstrapPayload, "recurringItems" | "commitments">): RecurringItem[] {
  const alreadyCounted = new Set(
    findDoubleDebts(recurringItems, commitments).map(({ bill }) => bill.id)
  );
  return recurringItems.filter(
    (i) => i.active && i.kind === "fixed_bill" && !alreadyCounted.has(i.id)
  );
}

/** Bills whose last payment month is known. */
export function listBillLoans(
  data: Pick<BootstrapPayload, "recurringItems" | "commitments">
): RecurringItem[] {
  return listOwnBills(data).filter((bill) => bill.loan_end_month);
}

/** What is left on the loans entered as bills. */
export function computeLoanDebt(
  data: Pick<BootstrapPayload, "recurringItems" | "commitments">,
  currentYm = getLocalYearMonth()
): LoanDebt {
  const bills = listOwnBills(data);
  return {
    remaining: round2(
      bills.reduce((sum, bill) => sum + bill.amount * countInstalmentsLeft(bill, currentYm), 0)
    ),
    undated: bills.some((b) => !b.loan_end_month && LOAN_RE.test(b.title)),
  };
}
