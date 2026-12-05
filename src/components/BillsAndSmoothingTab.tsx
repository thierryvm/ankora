"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CalendarClock,
  Sparkles,
  CheckCheck,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import {
  formatEur,
  formatShortDate,
  FREQUENCY_LABELS,
  getActivePhase,
  getMonthlyCommitmentCost,
  round2,
  TAX_CATEGORIES,
  toMonthlyAmount,
} from "@/lib/budget";
import type { BootstrapPayload, Frequency, RecurringKind } from "@/lib/types";

interface BillsAndSmoothingTabProps {
  data: BootstrapPayload;
  onToggleRecurringPaid: (id: string, yearMonth: string) => Promise<void>;
  onToggleCommitmentPaid: (id: string, yearMonth: string) => Promise<void>;
  onFundProvisionMonth: (id: string) => Promise<void>;
  onMarkProvisionPaid: (id: string) => Promise<void>;
  onCreateRecurring: (payload: {
    title: string;
    kind: RecurringKind;
    amount: number;
    frequency: Frequency;
    account_id: string | null;
    provision_account_id: string | null;
    provisioned_so_far: number;
    due_day: number;
    next_due_date: string | null;
    category: string;
    tax_category: string | null;
    notes: string;
  }) => Promise<void>;
  onDeleteRecurring: (id: string) => Promise<void>;
}

const MONTH_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function BillsAndSmoothingTab({
  data,
  onToggleRecurringPaid,
  onToggleCommitmentPaid,
  onFundProvisionMonth,
  onMarkProvisionPaid,
  onCreateRecurring,
  onDeleteRecurring,
}: BillsAndSmoothingTabProps) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth()); // 0..11
  const [sheetOpen, setSheetOpen] = useState(false);

  // Formulaire ajout
  const [kind, setKind] = useState<RecurringKind>("smoothed_provision");
  const [title, setTitle] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("annual");
  const [dueDay, setDueDay] = useState("15");
  const [nextDueDate, setNextDueDate] = useState("");
  const [provisionedStr, setProvisionedStr] = useState("0");
  const [category, setCategory] = useState("Impôts & Admin");
  const [taxCategory, setTaxCategory] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const yearMonth = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
  const monthLabel = `${MONTH_FR[selectedMonth]} ${selectedYear}`;

  const shiftMonth = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(d.getFullYear());
    setSelectedMonth(d.getMonth());
  };

  const incomes = useMemo(
    () => data.recurringItems.filter((i) => i.kind === "income" && i.active),
    [data.recurringItems]
  );
  const monthlyBills = useMemo(
    () =>
      data.recurringItems
        .filter((i) => i.kind === "fixed_bill" && i.active)
        .sort((a, b) => a.due_day - b.due_day),
    [data.recurringItems]
  );
  const smoothedItems = useMemo(
    () => data.recurringItems.filter((i) => i.kind === "smoothed_provision" && i.active),
    [data.recurringItems]
  );
  const activeCommitments = useMemo(
    () => data.commitments.filter((c) => c.status === "active" && getMonthlyCommitmentCost(c) > 0),
    [data.commitments]
  );

  // Calculs "CE MOIS" comme dans le pointage d'Ankora
  const monthlyStats = useMemo(() => {
    let totalDue = 0;
    let remainingDue = 0;
    let paidCount = 0;
    let totalCount = 0;

    for (const bill of monthlyBills) {
      totalCount++;
      totalDue += bill.amount;
      if (bill.paid_months.includes(yearMonth)) {
        paidCount++;
      } else {
        remainingDue += bill.amount;
      }
    }

    for (const com of activeCommitments) {
      const cost = getMonthlyCommitmentCost(com);
      totalCount++;
      totalDue += cost;
      if (com.paid_months.includes(yearMonth)) {
        paidCount++;
      } else {
        remainingDue += cost;
      }
    }

    const smoothedMonthlyEffort = round2(
      smoothedItems.reduce((s, i) => s + toMonthlyAmount(i.amount, i.frequency), 0)
    );
    const totalCountedMonthly = round2(totalDue + smoothedMonthlyEffort);

    return {
      totalDue: round2(totalDue),
      remainingDue: round2(remainingDue),
      paidCount,
      totalCount,
      smoothedMonthlyEffort,
      totalCountedMonthly,
      totalCountedAnnual: round2(totalCountedMonthly * 12),
    };
  }, [monthlyBills, activeCommitments, smoothedItems, yearMonth]);

  const handleMarkPastDue = async () => {
    const todayDay = new Date().getDate();
    for (const bill of monthlyBills) {
      if (bill.due_day <= todayDay && !bill.paid_months.includes(yearMonth)) {
        await onToggleRecurringPaid(bill.id, yearMonth);
      }
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(amountStr.replace(",", "."));
    const prov = Number(provisionedStr.replace(",", ".")) || 0;
    if (!title.trim() || !Number.isFinite(amount) || amount <= 0) return;

    const mainId = data.accounts.find((a) => a.role === "main")?.id ?? null;
    const savId = data.accounts.find((a) => a.role === "savings")?.id ?? null;

    setSaving(true);
    try {
      await onCreateRecurring({
        title: title.trim(),
        kind,
        amount,
        frequency: kind === "smoothed_provision" ? frequency : "monthly",
        account_id: mainId,
        provision_account_id: kind === "smoothed_provision" ? savId : null,
        provisioned_so_far: kind === "smoothed_provision" ? prov : 0,
        due_day: Math.min(31, Math.max(1, Number(dueDay) || 1)),
        next_due_date: nextDueDate || null,
        category,
        tax_category: taxCategory || null,
        notes: notes.trim(),
      });
      setTitle("");
      setAmountStr("");
      setProvisionedStr("0");
      setNotes("");
      setSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const previewMonthly = useMemo(() => {
    const a = Number(amountStr.replace(",", "."));
    if (!Number.isFinite(a) || a <= 0) return null;
    return toMonthlyAmount(a, kind === "smoothed_provision" ? frequency : "monthly");
  }, [amountStr, frequency, kind]);

  return (
    <div className="space-y-4 pb-6">
      {/* En-tête + Navigateur de mois Apple */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Mois précédent"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition active:bg-[var(--bg-control)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[120px] text-center text-[14px] font-semibold">
            {monthLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Mois suivant"
            className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition active:bg-[var(--bg-control)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-md shadow-teal-500/20 transition active:scale-95"
        >
          <Plus className="h-4 w-4" /> Ajouter
        </button>
      </div>

      {/* Carte CE MOIS — Encore à payer */}
      <section className="apple-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Ce mois · Encore à payer
            </p>
            <p className="mt-1 text-[34px] font-bold leading-none tracking-tight tabular-nums">
              {formatEur(monthlyStats.remainingDue)}
            </p>
            <p className="mt-1.5 text-[13px] text-[var(--brand-strong)] tabular-nums">
              {monthlyStats.paidCount} / {monthlyStats.totalCount} pointées
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[var(--text-secondary)]">À payer ce mois</p>
            <p className="mt-0.5 text-[17px] font-semibold tabular-nums">
              {formatEur(monthlyStats.totalDue)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              + {formatEur(monthlyStats.smoothedMonthlyEffort)} lissés
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-[12px] text-[var(--text-secondary)]">
            Touchez une pastille pour pointer vos paiements.
          </p>
          <button
            type="button"
            onClick={handleMarkPastDue}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--bg-control)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition active:scale-95"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Pointer passées
          </button>
        </div>
      </section>

      {/* Section 1 : Rentrées */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h3 className="text-[14px] font-semibold">Rentrées mensuelles</h3>
          <span className="text-[13px] font-semibold text-[var(--green)] tabular-nums">
            +{formatEur(incomes.reduce((s, i) => s + toMonthlyAmount(i.amount, i.frequency), 0))}
          </span>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {incomes.map((inc) => (
            <div key={inc.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="text-[14px] font-medium">{inc.title}</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Le {inc.due_day} du mois {inc.notes ? `· ${inc.notes}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[14px] font-semibold text-[var(--green)] tabular-nums">
                  +{formatEur(inc.amount)}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteRecurring(inc.id)}
                  aria-label="Supprimer"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2 : Factures mensuelles pointables */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <h3 className="text-[14px] font-semibold">Factures mensuelles</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {monthlyBills.filter((b) => !b.paid_months.includes(yearMonth)).length} à payer sur{" "}
              {monthlyBills.length}
            </p>
          </div>
          <span className="text-[14px] font-semibold tabular-nums">
            {formatEur(monthlyBills.reduce((s, b) => s + b.amount, 0))}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {monthlyBills.map((bill) => {
            const isPaid = bill.paid_months.includes(yearMonth);
            return (
              <div
                key={bill.id}
                className="flex items-center gap-3 px-4 py-3 transition active:bg-[var(--bg-card-hover)]"
              >
                <button
                  type="button"
                  onClick={() => onToggleRecurringPaid(bill.id, yearMonth)}
                  aria-label={`Pointer ${bill.title}`}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                    isPaid
                      ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                      : "border-[var(--border-strong)] bg-transparent"
                  }`}
                >
                  {isPaid && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </button>

                <div
                  className="min-w-0 flex-1 cursor-pointer"
                  onClick={() => onToggleRecurringPaid(bill.id, yearMonth)}
                >
                  <p
                    className={`truncate text-[14px] font-medium ${
                      isPaid ? "text-[var(--text-secondary)] line-through" : "text-[var(--text-primary)]"
                    }`}
                  >
                    {bill.title}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Jour {bill.due_day} · Mensuel
                    {bill.tax_category ? " · Déductible" : ""}
                  </p>
                </div>

                <span
                  className={`text-[14px] font-semibold tabular-nums ${
                    isPaid ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"
                  }`}
                >
                  {formatEur(bill.amount)}
                </span>

                <button
                  type="button"
                  onClick={() => onDeleteRecurring(bill.id)}
                  aria-label="Supprimer"
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3 : Engagements du mois (SPF Finances, etc.) */}
      {activeCommitments.length > 0 && (
        <section className="apple-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <h3 className="text-[14px] font-semibold">Engagements du mois</h3>
            <span className="text-[13px] font-semibold text-[var(--gold)] tabular-nums">
              {formatEur(activeCommitments.reduce((s, c) => s + getMonthlyCommitmentCost(c), 0))}
            </span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {activeCommitments.map((com) => {
              const isPaid = com.paid_months.includes(yearMonth);
              const phase = getActivePhase(com);
              const cost = getMonthlyCommitmentCost(com);
              return (
                <div key={com.id} className="flex items-center gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onToggleCommitmentPaid(com.id, yearMonth)}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                      isPaid
                        ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                        : "border-[var(--border-strong)]"
                    }`}
                  >
                    {isPaid && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{com.title}</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      {com.creditor}
                      {phase ? ` · Échéance ${phase.months_paid}/${phase.months_count}` : ""}
                    </p>
                  </div>
                  <span className="text-[14px] font-semibold text-[var(--gold)] tabular-nums">
                    {formatEur(cost)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 4 : Lissage des factures non mensuelles (Trimestriel / Annuel) */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-[var(--brand-strong)]" />
            <div>
              <h3 className="text-[14px] font-semibold">Provisions lissées (Épargne)</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Effort mensuel mis de côté :{" "}
                <strong className="text-[var(--brand-strong)] tabular-nums">
                  {formatEur(monthlyStats.smoothedMonthlyEffort)} / mois
                </strong>
              </p>
            </div>
          </div>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {smoothedItems.map((item) => {
            const monthly = toMonthlyAmount(item.amount, item.frequency);
            const pct = Math.min(100, Math.round((item.provisioned_so_far / Math.max(1, item.amount)) * 100));
            return (
              <div key={item.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[15px] font-semibold">{item.title}</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      {FREQUENCY_LABELS[item.frequency]} ({formatEur(item.amount)}) · Échéance{" "}
                      {formatShortDate(item.next_due_date)}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="inline-block rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[12px] font-semibold text-[var(--brand-strong)] tabular-nums">
                      {formatEur(monthly)} / mois
                    </span>
                  </div>
                </div>

                {/* Jauge de provisionnement */}
                <div>
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      Provisionné : <strong className="text-[var(--text-primary)]">{formatEur(item.provisioned_so_far)}</strong>
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {pct} % sur {formatEur(item.amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full rounded-full bg-[var(--brand)] transition-all duration-300"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onFundProvisionMonth(item.id)}
                    className="rounded-[10px] bg-[var(--bg-control)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition active:scale-95"
                  >
                    +1 mois ({formatEur(monthly)})
                  </button>
                  <button
                    type="button"
                    onClick={() => onMarkProvisionPaid(item.id)}
                    className="rounded-[10px] bg-[var(--brand-soft)] px-3 py-1.5 text-[12px] font-medium text-[var(--brand-strong)] transition active:scale-95"
                  >
                    Marquer payée
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecurring(item.id)}
                    aria-label="Supprimer"
                    className="ml-auto p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Carte récapitulative "Compté chaque mois" */}
      <section className="apple-card p-4">
        <h3 className="text-[14px] font-semibold">Compté chaque mois pour les factures</h3>
        <div className="mt-3 space-y-2 text-[13px]">
          <div className="flex justify-between">
            <span className="text-[var(--text-secondary)]">Factures mensuelles</span>
            <span className="font-medium tabular-nums">
              {formatEur(monthlyBills.reduce((s, b) => s + b.amount, 0))}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-secondary)]">Effort lissé (trimestriel + annuel)</span>
            <span className="font-medium text-[var(--brand-strong)] tabular-nums">
              {formatEur(monthlyStats.smoothedMonthlyEffort)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-secondary)]">Échéances d&apos;engagement</span>
            <span className="font-medium text-[var(--gold)] tabular-nums">
              {formatEur(activeCommitments.reduce((s, c) => s + getMonthlyCommitmentCost(c), 0))}
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between border-t border-[var(--border-subtle)] pt-2.5">
            <div>
              <p className="font-semibold">Total engagé par mois</p>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                Soit {formatEur(monthlyStats.totalCountedAnnual)} par an
              </p>
            </div>
            <span className="text-[18px] font-bold tabular-nums">
              {formatEur(monthlyStats.totalCountedMonthly)}
            </span>
          </div>
        </div>
      </section>

      {/* BottomSheet d'ajout */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Ajouter un flux récurrent"
        subtitle="Rentrée, facture mensuelle ou charge à lisser"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-3 rounded-[14px] bg-[var(--bg-control)] p-1 text-[12px] font-semibold">
            {(
              [
                { id: "smoothed_provision", label: "À lisser" },
                { id: "fixed_bill", label: "Mensuelle" },
                { id: "income", label: "Rentrée" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={`rounded-[10px] py-2 transition ${
                  kind === opt.id
                    ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Nom</label>
            <input
              type="text"
              required
              placeholder={
                kind === "smoothed_provision"
                  ? "Ex. Taxe voiture, Assurance habitation..."
                  : kind === "income"
                    ? "Ex. Salaire net, Allocations..."
                    : "Ex. Loyer, Internet..."
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Montant (€)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="300,00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
              />
            </div>

            {kind === "smoothed_provision" ? (
              <div className="space-y-1">
                <label className="text-[12px] text-[var(--text-secondary)]">Fréquence</label>
                <select
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as Frequency)}
                  className="apple-input w-full px-3 py-2.5 text-[14px]"
                >
                  <option value="annual">Annuel (÷ 12)</option>
                  <option value="semiannual">Semestriel (÷ 6)</option>
                  <option value="quarterly">Trimestriel (÷ 3)</option>
                </select>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[12px] text-[var(--text-secondary)]">Jour du mois</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>
            )}
          </div>

          {kind === "smoothed_provision" && previewMonthly !== null && (
            <div className="flex items-center gap-2 rounded-[14px] bg-[var(--brand-soft)] px-3.5 py-2.5 text-[13px] text-[var(--brand-strong)]">
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>
                Effort mensuel lissé : <strong className="tabular-nums">{formatEur(previewMonthly)} / mois</strong>
              </span>
            </div>
          )}

          {kind === "smoothed_provision" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[12px] text-[var(--text-secondary)]">Prochaine échéance</label>
                <input
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="apple-input w-full px-3 py-2.5 text-[14px]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[var(--text-secondary)]">Déjà provisionné (€)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={provisionedStr}
                  onChange={(e) => setProvisionedStr(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Catégorie</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Impôts (optionnel)</label>
              <select
                value={taxCategory}
                onChange={(e) => setTaxCategory(e.target.value)}
                className="apple-input w-full px-3 py-2.5 text-[14px]"
              >
                <option value="">Aucune</option>
                {TAX_CATEGORIES.map((tc) => (
                  <option key={tc.code} value={tc.code}>
                    {tc.shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Note</label>
            <input
              type="text"
              placeholder="Indication utile..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-[16px] bg-[var(--brand)] py-3.5 text-[15px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
          >
            {saving ? "Enregistrement..." : "Ajouter au budget"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
