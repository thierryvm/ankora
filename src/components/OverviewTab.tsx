"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowDownLeft,
  CheckCircle2,
  Sparkles,
  CalendarRange,
  AlertTriangle,
  PiggyBank,
  CreditCard,
  Plus,
  ChevronRight,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import {
  computeAnnualProjection,
  computeMonthlySummary,
  formatEur,
  formatShortDate,
  FREQUENCY_LABELS,
} from "@/lib/budget";
import { getCategoryMeta } from "@/lib/smart-categories";
import type { AnnualMonthProjection, BootstrapPayload } from "@/lib/types";

interface OverviewTabProps {
  data: BootstrapPayload;
  onExecuteTransfer: (payload: {
    title: string;
    amount: number;
    fromAccountId: string | null;
    toAccountId: string | null;
    isProvision: boolean;
    fundAllProvisions: boolean;
    notes: string;
  }) => Promise<void>;
  onOpenQuickExpense: () => void;
  onNavigate: (tab: "overview" | "bills" | "accounts" | "commitments") => void;
}

export function OverviewTab({
  data,
  onExecuteTransfer,
  onOpenQuickExpense,
  onNavigate,
}: OverviewTabProps) {
  const [mode, setMode] = useState<"monthly" | "annual">("monthly");
  const [selectedAnnualMonth, setSelectedAnnualMonth] = useState<AnnualMonthProjection | null>(null);
  const [busyTransfer, setBusyTransfer] = useState<string | null>(null);
  const [transferDone, setTransferDone] = useState<Record<string, boolean>>({});

  const summary = useMemo(
    () =>
      computeMonthlySummary(
        data.settings,
        data.accounts,
        data.recurringItems,
        data.commitments
      ),
    [data]
  );

  const annualProjection = useMemo(
    () =>
      computeAnnualProjection(
        data.settings,
        data.recurringItems,
        data.commitments
      ),
    [data]
  );

  const mainAccount = data.accounts.find((a) => a.role === "main") ?? data.accounts[0];
  const savingsAccount = data.accounts.find((a) => a.role === "savings") ?? data.accounts[1];
  const dailyAccount = data.accounts.find((a) => a.role === "daily") ?? data.accounts[2];

  const incomeBase = Math.max(1, summary.monthlyIncome);
  const pctFixed = Math.min(100, (summary.monthlyFixedBills / incomeBase) * 100);
  const pctSmooth = Math.min(100, (summary.monthlySmoothedProvisions / incomeBase) * 100);
  const pctCommit = Math.min(100, (summary.monthlyCommitments / incomeBase) * 100);
  const pctSave = Math.min(100, (summary.recommendedFreeSavings / incomeBase) * 100);
  const pctDaily = Math.max(0, 100 - pctFixed - pctSmooth - pctCommit - pctSave);

  const recentExpenses = data.transactions.slice(0, 5);

  const runTransfer = async (key: "savings" | "daily") => {
    setBusyTransfer(key);
    try {
      if (key === "savings" && summary.recommendedTransferToSavings > 0) {
        await onExecuteTransfer({
          title: "Virement provisions lissées & épargne",
          amount: summary.recommendedTransferToSavings,
          fromAccountId: mainAccount?.id ?? null,
          toAccountId: savingsAccount?.id ?? null,
          isProvision: true,
          fundAllProvisions: true,
          notes: `Provisions ${formatEur(summary.monthlySmoothedProvisions)} + Épargne libre ${formatEur(summary.recommendedFreeSavings)}`,
        });
      }
      if (key === "daily" && summary.recommendedTransferToDaily > 0) {
        await onExecuteTransfer({
          title: `Virement vie courante (${dailyAccount?.name ?? "Revolut"})`,
          amount: summary.recommendedTransferToDaily,
          fromAccountId: mainAccount?.id ?? null,
          toAccountId: dailyAccount?.id ?? null,
          isProvision: false,
          fundAllProvisions: false,
          notes: "Reste à vivre mensuel après charges, lissage et épargne",
        });
      }
      setTransferDone((prev) => ({ ...prev, [key]: true }));
    } finally {
      setBusyTransfer(null);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Segmented Control Apple : Mensuel / Annuel */}
      <div className="grid grid-cols-2 rounded-[14px] bg-[var(--bg-control)] p-1 text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => setMode("monthly")}
          className={`rounded-[11px] py-2 transition ${
            mode === "monthly"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Vue mensuelle
        </button>
        <button
          type="button"
          onClick={() => setMode("annual")}
          className={`rounded-[11px] py-2 transition ${
            mode === "annual"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Vue annuelle (12 mois)
        </button>
      </div>

      {mode === "monthly" ? (
        <>
          {/* Hero Card Apple Wallet — Réserve & Reste à vivre */}
          <section className="apple-card relative overflow-hidden p-5">
            <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-teal-500/15 blur-3xl" />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium uppercase tracking-wider text-[var(--brand-strong)]">
                  Reste à vivre · {dailyAccount?.name ?? "Vie courante"}
                </p>
                <p className="mt-1 text-[38px] font-bold leading-none tracking-tight text-[var(--text-primary)] tabular-nums">
                  {formatEur(summary.recommendedTransferToDaily)}
                </p>
                <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
                  Disponible après factures, provisions lissées, SPF et épargne libre
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenQuickExpense}
                className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--brand)] px-3.5 py-2 text-[13px] font-semibold text-white shadow-md shadow-teal-500/20 transition active:scale-95"
              >
                <Plus className="h-4 w-4" /> Dépense
              </button>
            </div>

            {/* Barre de répartition proportionnelle Apple Health */}
            <div className="mt-5">
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                <div style={{ width: `${pctFixed}%` }} className="bg-slate-400/80" />
                <div style={{ width: `${pctSmooth}%` }} className="bg-[var(--brand)]" />
                <div style={{ width: `${pctCommit}%` }} className="bg-[var(--gold)]" />
                <div style={{ width: `${pctSave}%` }} className="bg-[var(--green)]" />
                <div style={{ width: `${pctDaily}%` }} className="bg-[var(--blue)]" />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-5">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-slate-400" />
                  <span className="text-[var(--text-secondary)]">Fixes</span>
                  <span className="ml-auto font-medium tabular-nums">
                    {formatEur(summary.monthlyFixedBills)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--brand)]" />
                  <span className="text-[var(--text-secondary)]">Lissage</span>
                  <span className="ml-auto font-medium tabular-nums">
                    {formatEur(summary.monthlySmoothedProvisions)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--gold)]" />
                  <span className="text-[var(--text-secondary)]">SPF / Crédits</span>
                  <span className="ml-auto font-medium tabular-nums">
                    {formatEur(summary.monthlyCommitments)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--green)]" />
                  <span className="text-[var(--text-secondary)]">Épargne</span>
                  <span className="ml-auto font-medium tabular-nums">
                    {formatEur(summary.recommendedFreeSavings)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--blue)]" />
                  <span className="text-[var(--text-secondary)]">Revolut</span>
                  <span className="ml-auto font-medium tabular-nums">
                    {formatEur(summary.recommendedTransferToDaily)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 3 tuiles KPI nettes */}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate("bills")}
              className="apple-card p-3.5 text-left transition active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Rentrées / mois</p>
              <p className="mt-1 text-[17px] font-semibold text-[var(--green)] tabular-nums">
                {formatEur(summary.monthlyIncome)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("accounts")}
              className="apple-card p-3.5 text-left transition active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Provisions lissées</p>
              <p className="mt-1 text-[17px] font-semibold text-[var(--brand-strong)] tabular-nums">
                {formatEur(summary.totalProvisionedReserve)}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigate("commitments")}
              className="apple-card p-3.5 text-left transition active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Solde SPF / Crédits</p>
              <p className="mt-1 text-[17px] font-semibold text-[var(--gold)] tabular-nums">
                {formatEur(summary.totalCommitmentsRemaining)}
              </p>
            </button>
          </div>

          {/* Assistant de virements mensuels (le flux multi-comptes intelligent) */}
          <section className="apple-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold">Répartition du mois</h2>
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Virements recommandés depuis {mainAccount?.name ?? "votre compte principal"}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {/* Virement 1 : Principal -> Épargne (Provisions + Épargne libre) */}
              <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <PiggyBank className="h-4 w-4 text-[var(--green)]" />
                      <span className="truncate">
                        {mainAccount?.name ?? "Principal"} → {savingsAccount?.name ?? "Épargne"}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)] tabular-nums">
                      Provisions ({formatEur(summary.monthlySmoothedProvisions)}) + Épargne libre (
                      {formatEur(summary.recommendedFreeSavings)})
                    </p>
                  </div>
                  <p className="shrink-0 text-[18px] font-bold text-[var(--green)] tabular-nums">
                    {formatEur(summary.recommendedTransferToSavings)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyTransfer === "savings" || summary.recommendedTransferToSavings <= 0}
                  onClick={() => runTransfer("savings")}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--green-soft)] py-2.5 text-[13px] font-semibold text-[var(--green)] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {transferDone.savings ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Virement enregistré & provisions alimentées
                    </>
                  ) : busyTransfer === "savings" ? (
                    "Enregistrement..."
                  ) : (
                    <>
                      Valider ce virement vers {savingsAccount?.name ?? "l'épargne"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>

              {/* Virement 2 : Principal -> Revolut (Reste à vivre) */}
              <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <CreditCard className="h-4 w-4 text-[var(--blue)]" />
                      <span className="truncate">
                        {mainAccount?.name ?? "Principal"} → {dailyAccount?.name ?? "Revolut"}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Budget vie courante disponible pour le mois
                    </p>
                  </div>
                  <p className="shrink-0 text-[18px] font-bold text-[var(--blue)] tabular-nums">
                    {formatEur(summary.recommendedTransferToDaily)}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={busyTransfer === "daily" || summary.recommendedTransferToDaily <= 0}
                  onClick={() => runTransfer("daily")}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-[var(--blue-soft)] py-2.5 text-[13px] font-semibold text-[var(--blue)] transition active:scale-[0.98] disabled:opacity-50"
                >
                  {transferDone.daily ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Transféré vers {dailyAccount?.name ?? "Revolut"}
                    </>
                  ) : busyTransfer === "daily" ? (
                    "Enregistrement..."
                  ) : (
                    <>
                      Valider le transfert vie courante
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Dernières opérations */}
          <section className="apple-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold">Dernières opérations</h2>
              <button
                type="button"
                onClick={() => onNavigate("accounts")}
                className="text-[13px] font-medium text-[var(--brand-strong)]"
              >
                Tout voir
              </button>
            </div>

            {recentExpenses.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">
                Aucune opération encodée pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {recentExpenses.map((tx) => {
                  const cat = getCategoryMeta(tx.category);
                  const acc = data.accounts.find((a) => a.id === tx.account_id);
                  return (
                    <div key={tx.id} className="flex items-center gap-3 py-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--bg-control)] text-[16px]">
                        {tx.kind === "transfer" ? "↔️" : cat.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-medium text-[var(--text-primary)]">
                          {tx.title}
                        </p>
                        <p className="truncate text-[12px] text-[var(--text-secondary)]">
                          {acc?.name ?? "Compte"} · {formatShortDate(tx.occurred_on)}
                          {tx.notes ? ` · ${tx.notes}` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 text-[14px] font-semibold tabular-nums ${
                          tx.kind === "income"
                            ? "text-[var(--green)]"
                            : tx.kind === "transfer"
                              ? "text-[var(--blue)]"
                              : "text-[var(--text-primary)]"
                        }`}
                      >
                        {tx.kind === "income" ? "+" : tx.kind === "expense" ? "−" : ""}
                        {formatEur(tx.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        /* VUE ANNUELLE — 12 mois glissants */
        <div className="space-y-4">
          <section className="apple-card p-5">
            <div className="flex items-center gap-2 text-[var(--brand-strong)]">
              <CalendarRange className="h-4 w-4" />
              <span className="text-[12px] font-semibold uppercase tracking-wider">
                Projection sur 12 mois
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-[16px] bg-[var(--bg-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Rentrées / an</p>
                <p className="mt-1 text-[17px] font-bold text-[var(--green)] tabular-nums">
                  {formatEur(summary.monthlyIncome * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Factures fixes / an</p>
                <p className="mt-1 text-[17px] font-bold tabular-nums">
                  {formatEur(summary.monthlyFixedBills * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Provisions lissées / an</p>
                <p className="mt-1 text-[17px] font-bold text-[var(--brand-strong)] tabular-nums">
                  {formatEur(summary.monthlySmoothedProvisions * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-elevated)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Épargne libre / an</p>
                <p className="mt-1 text-[17px] font-bold text-[var(--blue)] tabular-nums">
                  {formatEur(summary.recommendedFreeSavings * 12)}
                </p>
              </div>
            </div>
          </section>

          <section className="apple-card divide-y divide-[var(--border-subtle)] overflow-hidden">
            <div className="px-4 py-3 text-[12px] text-[var(--text-secondary)]">
              Touchez un mois pour ouvrir sa cascade détaillée et les virements à prévoir.
            </div>
            {annualProjection.map((m) => (
              <button
                key={m.yearMonth}
                type="button"
                onClick={() => setSelectedAnnualMonth(m)}
                className="block w-full p-4 text-left transition hover:bg-[var(--bg-card-hover)] active:bg-[var(--bg-card-hover)]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-13 shrink-0 items-center justify-center rounded-[12px] bg-[var(--bg-control)] text-[12px] font-semibold">
                      {m.monthLabel}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-[14px] font-semibold">
                          Reste à vivre :{" "}
                          <span className="text-[var(--blue)] tabular-nums">
                            {formatEur(m.remainingForDaily)}
                          </span>
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--text-secondary)] tabular-nums">
                        Total engagé : <strong className="text-[var(--text-primary)]">{formatEur(m.totalCommitted)}</strong>
                        {" · "}Épargne : {formatEur(m.freeSavings)}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        Fixes {formatEur(m.fixedBills)} + Lissage {formatEur(m.smoothedTransfer)}
                        {m.commitmentsDue > 0 ? ` + SPF ${formatEur(m.commitmentsDue)}` : ""}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                </div>

                {m.annualBillsDueCount > 0 && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-[12px] bg-[var(--brand-soft)] px-3 py-2 text-[12px] text-[var(--brand-strong)]">
                    <ArrowDownLeft className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      <strong>À rapatrier de l&apos;épargne : {formatEur(m.annualBillsDueAmount)}</strong>{" "}
                      (pour payer {m.annualBillsNames.join(" + ")} sans toucher au budget du mois)
                    </span>
                  </div>
                )}

                {m.balloonReviewAlerts.length > 0 && (
                  <div className="mt-2 flex items-start gap-2 rounded-[12px] bg-[var(--gold-soft)] px-3 py-2 text-[12px] text-[var(--gold)]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{m.balloonReviewAlerts.join(" · ")}</span>
                  </div>
                )}
              </button>
            ))}
          </section>

          {/* BottomSheet Détail complet d'un mois de la vue annuelle */}
          <BottomSheet
            open={Boolean(selectedAnnualMonth)}
            onClose={() => setSelectedAnnualMonth(null)}
            title={selectedAnnualMonth ? `Détail — ${selectedAnnualMonth.fullMonthLabel}` : ""}
            subtitle="Cascade complète, virements et rapatriements prévus"
          >
            {selectedAnnualMonth && (
              <div className="space-y-4">
                {/* Cascade financière complète */}
                <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <p className="mb-3 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Équilibre du mois
                  </p>
                  <div className="space-y-2 text-[14px] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Rentrées mensuelles</span>
                      <span className="font-semibold text-[var(--green)]">
                        +{formatEur(selectedAnnualMonth.income)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Factures mensuelles fixes</span>
                      <span>−{formatEur(selectedAnnualMonth.fixedBills)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">
                        Effort lissé (vers {savingsAccount?.name ?? "Épargne"})
                      </span>
                      <span className="text-[var(--brand-strong)]">
                        −{formatEur(selectedAnnualMonth.smoothedTransfer)}
                      </span>
                    </div>
                    {selectedAnnualMonth.commitmentsDue > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[var(--text-secondary)]">Engagements (SPF / crédits)</span>
                        <span className="text-[var(--gold)]">
                          −{formatEur(selectedAnnualMonth.commitmentsDue)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2 font-semibold">
                      <span>Total des charges engagées</span>
                      <span>−{formatEur(selectedAnnualMonth.totalCommitted)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Épargne libre prévue</span>
                      <span className="text-[var(--green)]">
                        −{formatEur(selectedAnnualMonth.freeSavings)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="font-semibold">
                        Reste à vivre ({dailyAccount?.name ?? "Revolut"})
                      </span>
                      <span className="text-[20px] font-bold text-[var(--blue)]">
                        {formatEur(selectedAnnualMonth.remainingForDaily)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Virements à faire ce mois-là */}
                <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Mouvements entre comptes ce mois-ci
                  </p>
                  <div className="space-y-2.5 text-[13px] tabular-nums">
                    <div className="flex items-center justify-between rounded-[12px] bg-[var(--bg-elevated)] px-3 py-2.5">
                      <span>
                        {mainAccount?.name ?? "Principal"} → {savingsAccount?.name ?? "Épargne"}
                      </span>
                      <strong className="text-[var(--green)]">
                        {formatEur(selectedAnnualMonth.transferToSavings)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between rounded-[12px] bg-[var(--bg-elevated)] px-3 py-2.5">
                      <span>
                        {mainAccount?.name ?? "Principal"} → {dailyAccount?.name ?? "Revolut"}
                      </span>
                      <strong className="text-[var(--blue)]">
                        {formatEur(selectedAnnualMonth.remainingForDaily)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Factures annuelles/trimestrielles à payer ce mois -> Rapatriement depuis l'épargne */}
                {selectedAnnualMonth.annualBillsDetails.length > 0 && (
                  <div className="rounded-[18px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-[var(--brand-strong)]">
                        Rapatriement depuis {savingsAccount?.name ?? "Épargne"}
                      </p>
                      <span className="text-[16px] font-bold text-[var(--brand-strong)] tabular-nums">
                        {formatEur(selectedAnnualMonth.annualBillsDueAmount)}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Votre effort lissé reste toujours à{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatEur(selectedAnnualMonth.smoothedTransfer)}/mois
                      </strong>
                      . Comme ces factures tombent ce mois-ci, rapatriez simplement leur montant depuis
                      votre poche provisions vers {mainAccount?.name ?? "votre compte principal"} pour
                      les régler :
                    </p>
                    <div className="mt-2.5 space-y-1.5">
                      {selectedAnnualMonth.annualBillsDetails.map((b, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between rounded-[10px] bg-[var(--bg-card)]/70 px-3 py-2 text-[13px]"
                        >
                          <span>
                            {b.title}{" "}
                            <span className="text-[11px] text-[var(--text-muted)]">
                              ({FREQUENCY_LABELS[b.frequency]})
                            </span>
                          </span>
                          <strong className="tabular-nums">{formatEur(b.amount)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedAnnualMonth.balloonReviewAlerts.length > 0 && (
                  <div className="rounded-[18px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] p-4 text-[13px] text-[var(--gold)]">
                    <p className="font-semibold">Alerte d&apos;engagement à réviser</p>
                    <p className="mt-1">{selectedAnnualMonth.balloonReviewAlerts.join(" · ")}</p>
                  </div>
                )}
              </div>
            )}
          </BottomSheet>
        </div>
      )}
    </div>
  );
}
