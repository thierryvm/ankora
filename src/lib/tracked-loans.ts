import { formatEur, round2 } from "./budget";
import { countInstalmentsLeft, LOAN_RE } from "./loan-debt";
import type { RecurringItem, Transaction } from "./types";

export interface TrackedLoanStatus {
  instalmentsLeft: number;
  remaining: number;
  /** Past months without a tick, counted from the first ticked one. */
  missedMonths: string[];
}

function nextMonth(ym: string): string {
  const [year, month] = ym.split("-").map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, "0")}`;
}

/** Where a loan paid by someone else stands. Nothing here ever enters a total of the user. */
export function getTrackedLoanStatus(
  loan: Pick<RecurringItem, "amount" | "loan_end_month" | "paid_months">,
  currentYm: string
): TrackedLoanStatus {
  const instalmentsLeft = countInstalmentsLeft(loan, currentYm);
  const missedMonths: string[] = [];
  const first = [...loan.paid_months].sort()[0];
  const end = loan.loan_end_month ?? currentYm;
  for (let ym = first; ym && ym < currentYm && ym <= end; ym = nextMonth(ym)) {
    if (!loan.paid_months.includes(ym)) missedMonths.push(ym);
  }
  return { instalmentsLeft, remaining: round2(loan.amount * instalmentsLeft), missedMonths };
}

export function formatLoanMonth(ym: string): string {
  return new Date(`${ym}-15T12:00:00`).toLocaleDateString("fr-BE", {
    month: "long",
    year: "numeric",
  });
}

/** « 12 mensualités · fin mai 2029 », the same words on every screen. */
export function describeLoan(
  loan: Pick<RecurringItem, "amount" | "loan_end_month" | "paid_months">,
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
