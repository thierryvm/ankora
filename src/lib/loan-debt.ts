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

export type LoanSchedule = Pick<
  RecurringItem,
  "loan_end_month" | "loan_followed_from" | "paid_months"
>;

function nextMonth(ym: string): string {
  const [year, month] = ym.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/**
 * Months still to pay on a loan: every one without a tick since the loan was entered.
 * Time alone never pays anything, so a month that went by without a tick stays in the list.
 */
export function listUnpaidMonths(loan: LoanSchedule, currentYm: string): string[] {
  if (!loan.loan_end_month) return [];
  const unpaid: string[] = [];
  for (let ym = loan.loan_followed_from ?? currentYm; ym <= loan.loan_end_month; ym = nextMonth(ym)) {
    if (!loan.paid_months.includes(ym)) unpaid.push(ym);
  }
  return unpaid;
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
      bills.reduce((sum, bill) => sum + bill.amount * listUnpaidMonths(bill, currentYm).length, 0)
    ),
    undated: bills.some((b) => !b.loan_end_month && LOAN_RE.test(b.title)),
  };
}
