import { formatEur, round2 } from "./budget";
import { LOAN_RE, listUnpaidMonths, type LoanSchedule } from "./loan-debt";
import type { RecurringItem, Transaction } from "./types";

export interface TrackedLoanStatus {
  instalmentsLeft: number;
  remaining: number;
  /** Past months without a tick: still owed until the user says otherwise. */
  missedMonths: string[];
}

/** Where a loan stands, whoever pays it. */
export function getTrackedLoanStatus(
  loan: LoanSchedule & Pick<RecurringItem, "amount">,
  currentYm: string
): TrackedLoanStatus {
  const unpaid = listUnpaidMonths(loan, currentYm);
  return {
    instalmentsLeft: unpaid.length,
    remaining: round2(loan.amount * unpaid.length),
    missedMonths: unpaid.filter((ym) => ym < currentYm),
  };
}

export function formatLoanMonth(ym: string): string {
  return new Date(`${ym}-15T12:00:00`).toLocaleDateString("fr-BE", {
    month: "long",
    year: "numeric",
  });
}

/** « 12 mensualités · fin mai 2029 », the same words on every screen. */
export function describeLoan(
  loan: LoanSchedule & Pick<RecurringItem, "amount">,
  currentYm: string,
  withRemaining = false
): string {
  const { instalmentsLeft, remaining } = getTrackedLoanStatus(loan, currentYm);
  const left = `${instalmentsLeft} mensualité${instalmentsLeft > 1 ? "s" : ""}`;
  return [
    instalmentsLeft === 0 ? "Terminé" : withRemaining ? `Reste ${formatEur(remaining)} · ${left}` : left,
    loan.loan_end_month ? `fin ${formatLoanMonth(loan.loan_end_month)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A debit of the exact amount that also looks like the loan, not a purchase of the same price. */
export function isTrackedLoanDebit(
  tx: Pick<Transaction, "title" | "amount" | "kind">,
  loans: RecurringItem[]
): boolean {
  if (tx.kind !== "expense") return false;
  const title = tx.title.trim().toLowerCase();
  return loans.some((loan) => {
    if (Math.abs(loan.amount - tx.amount) >= 0.01) return false;
    const unusualAmount = !Number.isInteger(round2(loan.amount));
    return unusualAmount || LOAN_RE.test(title) || title.includes(loan.title.trim().toLowerCase());
  });
}
