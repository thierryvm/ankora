"use client";

import { ChevronRight } from "lucide-react";
import { formatEur, getLocalYearMonth } from "@/lib/budget";
import { listBillLoans } from "@/lib/loan-debt";
import { describeLoan, formatLoanMonth, getTrackedLoanStatus } from "@/lib/tracked-loans";
import type { BootstrapPayload } from "@/lib/types";
import { LoanMissedMonths } from "./LoanMissedMonths";

interface LoansCardProps {
  data: BootstrapPayload;
  onOpenBills: () => void;
}

/** Every dated loan, read only: the monthly tick lives in the bills tab and nowhere else. */
export function LoansCard({ data, onOpenBills }: LoansCardProps) {
  const currentYm = getLocalYearMonth();
  const loans = [...listBillLoans(data), ...(data.trackedLoans ?? [])];
  if (loans.length === 0) return null;

  return (
    <section aria-label="Crédits" className="apple-card overflow-hidden">
      <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
        <h3 className="text-[15px] font-semibold">Crédits</h3>
        <p className="text-[11.5px] text-[var(--text-secondary)]">
          Affichés à part : ils ne s&apos;ajoutent pas au total restant dû ci-dessus
        </p>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
        {loans.map((loan) => {
          const { remaining } = getTrackedLoanStatus(loan, currentYm);
          const isPaid = loan.paid_months.includes(currentYm);
          return (
            <div key={loan.id} className="px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 truncate text-[14px] font-semibold">{loan.title}</p>
                <p className="shrink-0 text-[15px] font-semibold tabular-nums">
                  {remaining > 0 ? `Reste ${formatEur(remaining)}` : "Terminé"}
                </p>
              </div>
              <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                {formatEur(loan.amount)} par mois · {describeLoan(loan, currentYm)}
              </p>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                {loan.tracked_only
                  ? "Payé par quelqu'un d'autre, hors de tes totaux"
                  : "Mensualité déjà comptée dans tes factures"}
                {loan.loan_end_month && currentYm <= loan.loan_end_month
                  ? ` · ${formatLoanMonth(currentYm)} : ${isPaid ? "payé" : "pas encore coché"}`
                  : ""}
              </p>
              <LoanMissedMonths loan={loan} />
            </div>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onOpenBills}
        className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 text-left text-[12.5px] font-semibold text-[var(--brand-strong)]"
      >
        Cocher ou modifier dans Factures
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
    </section>
  );
}
