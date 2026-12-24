import { getLocalYearMonth } from "@/lib/budget";
import { formatLoanMonth, getTrackedLoanStatus } from "@/lib/tracked-loans";
import type { RecurringItem } from "@/lib/types";

/** Past months of a loan that nobody ticked: they stay in what is left to pay. */
export function LoanMissedMonths({ loan }: { loan: RecurringItem }) {
  const { missedMonths } = getTrackedLoanStatus(loan, getLocalYearMonth());
  if (missedMonths.length === 0) return null;
  return (
    <p className="text-[12px] font-medium text-[var(--gold)]">
      À vérifier : {missedMonths.map(formatLoanMonth).join(", ")}, pas coché
    </p>
  );
}
