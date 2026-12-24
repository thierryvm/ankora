"use client";

import { Check, Pencil } from "lucide-react";
import { formatEur, getLocalYearMonth } from "@/lib/budget";
import { getTrackedLoanStatus } from "@/lib/tracked-loans";
import type { RecurringItem } from "@/lib/types";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";

interface TrackedLoansSectionProps {
  loans: RecurringItem[];
  /** Month shown on the screen (YYYY-MM). */
  yearMonth: string;
  onToggle: (id: string) => void;
  onEdit: (loan: RecurringItem) => void;
  onDelete: (id: string) => void;
}

const monthLabel = (ym: string) =>
  new Date(`${ym}-15T12:00:00`).toLocaleDateString("fr-BE", { month: "long", year: "numeric" });

/** Loans paid by someone else: one tick a month, and no effect on any total. */
export function TrackedLoansSection({
  loans,
  yearMonth,
  onToggle,
  onEdit,
  onDelete,
}: TrackedLoansSectionProps) {
  if (loans.length === 0) return null;

  return (
    <section aria-label="Crédits suivis" className="apple-card overflow-hidden">
      <div className="border-b border-[var(--border-subtle)] px-4 py-3">
        <h3 className="text-[14px] font-semibold">Crédits suivis</h3>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Payés par quelqu&apos;un d&apos;autre, jamais comptés dans tes totaux
        </p>
      </div>
      <div className="divide-y divide-[var(--border-subtle)]">
        {loans.map((loan) => {
          const isPaid = loan.paid_months.includes(yearMonth);
          const isOver = Boolean(loan.loan_end_month && yearMonth > loan.loan_end_month);
          const status = getTrackedLoanStatus(loan, getLocalYearMonth());
          return (
            <div key={loan.id} className="flex items-center gap-3 px-4 py-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={isPaid}
                disabled={isOver}
                onClick={() => onToggle(loan.id)}
                aria-label={`${loan.title} payé en ${monthLabel(yearMonth)}`}
                className={`tap-area flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition active:scale-90 disabled:opacity-40 ${
                  isPaid
                    ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                    : "border-[var(--border-strong)] bg-transparent"
                }`}
              >
                {isPaid && <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />}
              </button>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium">
                  <span className="truncate">{loan.title}</span>
                  {isPaid && (
                    <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-strong)]">
                      Payé
                    </span>
                  )}
                </p>
                <p className="text-[12px] text-[var(--text-muted)]">
                  {status.instalmentsLeft > 0
                    ? `Reste ${formatEur(status.remaining)} · ${status.instalmentsLeft} mensualité${status.instalmentsLeft > 1 ? "s" : ""}`
                    : "Terminé"}
                  {loan.loan_end_month && ` · fin ${monthLabel(loan.loan_end_month)}`}
                </p>
                {status.missedMonths.length > 0 && (
                  <p className="text-[12px] font-medium text-[var(--gold)]">
                    Pas coché : {status.missedMonths.map(monthLabel).join(", ")}
                  </p>
                )}
              </div>
              <span className="shrink-0 whitespace-nowrap text-[14px] font-semibold tabular-nums text-[var(--text-secondary)]">
                {formatEur(loan.amount)}
              </span>
              <button
                type="button"
                onClick={() => onEdit(loan)}
                aria-label={`Modifier ${loan.title}`}
                title={`Modifier ${loan.title}`}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <ConfirmDeleteButton
                label={`Supprimer ${loan.title}`}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                onConfirm={() => onDelete(loan.id)}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
