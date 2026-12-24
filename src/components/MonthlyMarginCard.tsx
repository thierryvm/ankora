"use client";

import { ChevronRight, Wallet } from "lucide-react";
import { formatEur } from "@/lib/budget";
import type { MonthlySummary } from "@/lib/types";
import { InfoTooltip } from "./InfoTooltip";

interface MonthlyMarginCardProps {
  summary: MonthlySummary;
  /** A loan bill has no last payment month yet. */
  undatedLoan: boolean;
  hasDebts: boolean;
  onOpenLoans: () => void;
}

/** What a normal month leaves. Debts spread over years are never taken off here in one go. */
export function MonthlyMarginCard({
  summary,
  undatedLoan,
  hasDebts,
  onOpenLoans,
}: MonthlyMarginCardProps) {
  const margin = summary.availableAfterCommitted;
  const rows = [
    { label: "Rentrées", amount: summary.monthlyIncome },
    { label: "Factures mensuelles", amount: -summary.monthlyFixedBills },
    { label: "Provisions lissées", amount: -summary.monthlySmoothedProvisions },
    { label: "Engagements & SPF", amount: -summary.monthlyCommitments },
  ].filter((row, index) => index === 0 || row.amount !== 0);

  return (
    <section aria-label="Ce qu'il te reste chaque mois" className="apple-card p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[var(--brand-strong)]" aria-hidden="true" />
          <h3 className="flex items-center gap-1.5 text-[14.5px] font-semibold">
            <span>Il te reste chaque mois</span>
            <InfoTooltip
              label="Il te reste chaque mois"
              text="Tes rentrées moins tes factures, tes provisions et tes engagements d'un mois normal. C'est le même calcul que dans ton plan de virements. Tes courses et tes dépenses du quotidien sortent de ce montant."
            />
          </h3>
        </div>
        <span
          className={`display-figure whitespace-nowrap text-[20px] font-semibold tabular-nums ${
            margin >= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
          }`}
        >
          {formatEur(margin)}
        </span>
      </div>

      {margin < 0 && (
        <p className="mt-3 rounded-[12px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium leading-relaxed text-[var(--text-primary)]">
          Un mois normal te coûte {formatEur(-margin)} de plus que tes rentrées. Regarde d&apos;abord
          tes factures.
        </p>
      )}

      <dl className="mt-4 space-y-2 text-[12.5px] tabular-nums">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3">
            <dt className="text-[var(--text-secondary)]">{row.label}</dt>
            <dd className="font-semibold">
              {row.amount < 0 ? "−" : ""}
              {formatEur(Math.abs(row.amount))}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-[var(--border-subtle)] pt-2">
          <dt className="text-[var(--text-secondary)]">Sur tous tes comptes aujourd&apos;hui</dt>
          <dd className="font-semibold">{formatEur(summary.totalNetWorth)}</dd>
        </div>
      </dl>

      {hasDebts && (
        <button
          type="button"
          onClick={onOpenLoans}
          className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 text-left text-[12.5px] font-semibold text-[var(--brand-strong)]"
        >
          Voir tes crédits et engagements, à part
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      )}
      {undatedLoan && (
        <p className="mt-2 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
          Un crédit de tes factures n&apos;a pas encore de date de fin : ouvre-le dans Factures et
          choisis sa dernière mensualité pour voir ce qu&apos;il reste.
        </p>
      )}
    </section>
  );
}
