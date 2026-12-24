"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Minus,
  Pencil,
  Trash2,
  CalendarClock,
  Sparkles,
  CheckCheck,
  RotateCcw,
  ArrowRightLeft,
  AlertTriangle,
  ShieldCheck,
  X,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { LoanMissedMonths } from "./LoanMissedMonths";
import { LoanEndPicker } from "./LoanEndPicker";
import { TrackedLoansSection } from "./TrackedLoansSection";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";
import { IncomePresetIcon } from "./CategoryIcon";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { AppleDayOfMonthPicker } from "./AppleStepperPicker";
import {
  buildCommitmentSchedule,
  formatEur,
  formatShortDate,
  FREQUENCY_LABELS,
  getActivePhase,
  getMonthlyCommitmentCost,
  round2,
  getLocalYearMonth,
  TAX_CATEGORIES,
  toMonthlyAmount,
} from "@/lib/budget";
import { isWithinUndoWindow } from "@/lib/transfer-undo";
import { describeLoan } from "@/lib/tracked-loans";
import { useNow } from "@/lib/use-now";
import { parseAmount, reportInvalidAmount } from "@/lib/parse-amount";
import type { BootstrapPayload, Frequency, RecurringItem, RecurringKind } from "@/lib/types";

export interface UndoPaidMeta {
  itemId: string;
  title: string;
  previousProvisioned: number;
  previousDueDate: string | null;
  createdTransactionId: string | null;
}

export interface ToggleBillSyncMeta {
  type?: "toggle_month_paid";
  title?: string;
  amount?: number;
  paid?: boolean;
  balanceSynced?: boolean;
  alreadyInTransactions?: boolean;
  accountName?: string | null;
}

interface BillsAndSmoothingTabProps {
  data: BootstrapPayload;
  onToggleRecurringPaid: (
    id: string,
    yearMonth: string,
    syncBalance?: boolean
  ) => Promise<ToggleBillSyncMeta | null | void>;
  onToggleCommitmentPaid: (id: string, yearMonth: string) => Promise<void>;
  onFundProvisionMonth: (id: string) => Promise<void>;
  onUnfundProvisionMonth: (id: string) => Promise<void>;
  onMarkProvisionPaid: (id: string) => Promise<UndoPaidMeta | null>;
  onUndoMarkProvisionPaid: (meta: UndoPaidMeta) => Promise<void>;
  onExecuteMonthlyProvisions?: (payload: {
    title: string;
    amount: number;
    fromAccountId: string;
    toAccountId: string;
    fundProvisionIds: string[];
    repatriateProvisionIds: string[];
    skipBalanceUpdate?: boolean;
    occurredOn?: string;
    notes: string;
  }) => Promise<{
    transactionId?: string | null;
    repatriatedSnapshots?: Array<{ id: string; previousProvisioned: number }>;
  } | null | void>;
  onUndoMonthlyProvisions?: (payload: {
    transactionId: string;
    fundIds?: string[];
    repatRestores?: Array<{ id: string; amount: number }>;
  }) => Promise<boolean>;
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
    loan_end_month: string | null;
    tracked_only: boolean;
    category: string;
    tax_category: string | null;
    notes: string;
  }) => Promise<boolean>;
  onUpdateRecurring: (payload: {
    id: string;
    title: string;
    amount: number;
    frequency: Frequency;
    account_id: string | null;
    due_day: number;
    provisioned_so_far: number;
    next_due_date: string | null;
    loan_end_month: string | null;
    tracked_only: boolean;
    category: string;
    tax_category: string | null;
    notes: string;
  }) => Promise<boolean>;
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

const BELGIAN_INCOME_PRESETS = [
  { label: "Salaire net", iconKind: "salary", category: "Salaire" },
  { label: "Solidaris (Mutuelle)", iconKind: "health", category: "Mutuelle / Indemnités" },
  { label: "Ethias", iconKind: "insurance", category: "Assurance / Indemnités" },
  { label: "Mutualité Chrétienne", iconKind: "health", category: "Mutuelle / Indemnités" },
  { label: "Partenamut", iconKind: "health", category: "Mutuelle / Indemnités" },
  { label: "Allocations familiales", iconKind: "family", category: "Allocations" },
  { label: "ONEM / Allocations", iconKind: "allowance", category: "Allocations" },
  { label: "Pension", iconKind: "pension", category: "Pension" },
  { label: "Revenu complémentaire", iconKind: "other", category: "Complément" },
];

export function BillsAndSmoothingTab({
  data,
  onToggleRecurringPaid,
  onToggleCommitmentPaid,
  onFundProvisionMonth,
  onUnfundProvisionMonth,
  onMarkProvisionPaid,
  onUndoMarkProvisionPaid,
  onExecuteMonthlyProvisions,
  onUndoMonthlyProvisions,
  onCreateRecurring,
  onUpdateRecurring,
  onDeleteRecurring,
}: BillsAndSmoothingTabProps) {
  const now = new Date();
  const currentTime = useNow();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RecurringItem | null>(null);
  const [undoBanner, setUndoBanner] = useState<UndoPaidMeta | null>(null);
  const [syncBalanceOnCheck, setSyncBalanceOnCheck] = useState<boolean>(true);
  const [billSyncNotice, setBillSyncNotice] = useState<string | null>(null);
  const [busyProvTransfer, setBusyProvTransfer] = useState(false);
  const [confirmProvOpen, setConfirmProvOpen] = useState(false);
  const [alsoBumpGaugesOnAlreadyDone, setAlsoBumpGaugesOnAlreadyDone] = useState(false);
  const [confirmUndoProvId, setConfirmUndoProvId] = useState<string | null>(null);
  const [provActionNotice, setProvActionNotice] = useState<string | null>(null);
  const [provUndoSnapshots, setProvUndoSnapshots] = useState<
    Record<
      string,
      { fundIds: string[]; repatRestores: Array<{ id: string; amount: number }> }
    >
  >({});

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("ankora_bill_sync_balance_v1");
      if (saved === "0") setSyncBalanceOnCheck(false);
    } catch {
      // Ignore
    }
  }, []);

  const toggleSyncBalancePref = () => {
    setSyncBalanceOnCheck((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("ankora_bill_sync_balance_v1", next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleToggleBillWithNotice = async (bill: RecurringItem) => {
    const meta = await onToggleRecurringPaid(bill.id, yearMonth, syncBalanceOnCheck);
    if (meta && meta.type === "toggle_month_paid") {
      if (meta.paid) {
        if (meta.balanceSynced) {
          setBillSyncNotice(
            `${bill.title} (${formatEur(bill.amount)}) pointée · solde ${meta.accountName ?? "du compte"} débité automatiquement.`
          );
        } else if (meta.alreadyInTransactions) {
          setBillSyncNotice(
            `${bill.title} pointée · déjà présente dans tes opérations de ce mois (aucun doublon débité).`
          );
        } else {
          setBillSyncNotice(`${bill.title} pointée (solde laissé inchangé).`);
        }
      } else if (meta.balanceSynced) {
        setBillSyncNotice(
          `${bill.title} dépointée · écriture annulée et ${formatEur(bill.amount)} recrédités.`
        );
      } else {
        setBillSyncNotice(`${bill.title} repassée « À payer ».`);
      }
      setTimeout(() => setBillSyncNotice(null), 5000);
    }
  };

  // Formulaire ajout / édition
  const [kind, setKind] = useState<RecurringKind>("smoothed_provision");
  const [title, setTitle] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [frequency, setFrequency] = useState<Frequency>("annual");
  const [accountId, setAccountId] = useState<string>("");
  const [dueDay, setDueDay] = useState("15");
  const [nextDueDate, setNextDueDate] = useState("");
  const [provisionedStr, setProvisionedStr] = useState("0");
  const [category, setCategory] = useState("Impôts & Admin");
  const [taxCategory, setTaxCategory] = useState("");
  const [loanEnd, setLoanEnd] = useState("");
  const [trackedOnly, setTrackedOnly] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const yearMonth = `${selectedYear}-${String(selectedMonth + 1).padStart(2, "0")}`;
  const monthLabel = `${MONTH_FR[selectedMonth]} ${selectedYear}`;

  const shiftMonth = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(d.getFullYear());
    setSelectedMonth(d.getMonth());
    setConfirmProvOpen(false);
    setConfirmUndoProvId(null);
  };

  const incomes = useMemo(
    () =>
      data.recurringItems
        .filter((i) => i.kind === "income" && i.active)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [data.recurringItems]
  );
  const monthlyBills = useMemo(
    () =>
      data.recurringItems
        .filter((i) => i.kind === "fixed_bill" && i.active)
        .sort((a, b) => a.due_day - b.due_day || a.title.localeCompare(b.title)),
    [data.recurringItems]
  );
  const smoothedItems = useMemo(
    () =>
      data.recurringItems
        .filter((i) => i.kind === "smoothed_provision" && i.active)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [data.recurringItems]
  );

  // Pilote Net Mensuel des Provisions Lissées pour le mois sélectionné (compensation auto avec les échéances dues ce mois-là)
  const smoothingMonthPlan = useMemo(() => {
    const mainAcc = data.accounts.find((a) => a.role === "main") ?? data.accounts[0] ?? null;
    const savingsAcc =
      data.accounts.find((a) => a.role === "savings") ??
      data.accounts.find((a) => a.id !== mainAcc?.id) ??
      null;

    const isDueInSelectedMonth = (item: RecurringItem): boolean => {
      if (!item.next_due_date || !/^\d{4}-\d{2}-\d{2}$/.test(item.next_due_date)) return false;
      const [dueY, dueM] = item.next_due_date.split("-").map(Number);
      const diffMonths = (selectedYear - dueY) * 12 + (selectedMonth + 1 - dueM);
      if (diffMonths < 0) return false;
      const step =
        item.frequency === "quarterly"
          ? 3
          : item.frequency === "semiannual"
            ? 6
            : item.frequency === "annual"
              ? 12
              : 1;
      return diffMonths % step === 0;
    };

    const dueItems = smoothedItems.filter(isDueInSelectedMonth);
    const ongoingItems = smoothedItems.filter((i) => !isDueInSelectedMonth(i));

    const ongoingMonthlyTotal = round2(
      ongoingItems.reduce((s, i) => s + toMonthlyAmount(i.amount, i.frequency), 0)
    );
    const dueTotalAmount = round2(dueItems.reduce((s, i) => s + i.amount, 0));
    const repatriateReserveTotal = round2(
      dueItems.reduce((s, i) => s + Math.min(i.amount, i.provisioned_so_far), 0)
    );
    const remainingCashToComplete = round2(Math.max(0, dueTotalAmount - repatriateReserveTotal));
    // > 0 : virer net vers Épargne ; < 0 : rapatrier net vers Principal
    const netToSavings = round2(ongoingMonthlyTotal - repatriateReserveTotal);

    const validatedTx = data.transactions.find(
      (tx) =>
        tx.kind === "transfer" &&
        tx.occurred_on.startsWith(yearMonth) &&
        (tx.is_provision_transfer ||
          tx.category.toLowerCase().includes("provision") ||
          tx.notes.toLowerCase().includes("provisions lissées"))
    );

    const existingSavingsTransfer = !validatedTx
      ? data.transactions.find(
          (tx) =>
            tx.occurred_on.startsWith(yearMonth) &&
            ((tx.kind === "transfer" &&
              mainAcc &&
              savingsAcc &&
              tx.account_id === mainAcc.id &&
              tx.to_account_id === savingsAcc.id) ||
              (tx.kind === "expense" &&
                mainAcc &&
                tx.account_id === mainAcc.id &&
                /épargne|epargne|provision/i.test(`${tx.title} ${tx.category}`)))
        ) ?? null
      : null;

    const isOutToSavings = netToSavings > 0;
    const absNet = round2(Math.abs(netToSavings));
    const sourceAcc = isOutToSavings ? mainAcc : savingsAcc;
    const targetAcc = isOutToSavings ? savingsAcc : mainAcc;
    const projectedSourceBalance = sourceAcc ? round2(sourceAcc.balance - absNet) : 0;
    const projectedTargetBalance = targetAcc ? round2(targetAcc.balance + absNet) : 0;

    return {
      mainAcc,
      savingsAcc,
      sourceAcc,
      targetAcc,
      isOutToSavings,
      absNet,
      projectedSourceBalance,
      projectedTargetBalance,
      dueItems,
      ongoingItems,
      ongoingMonthlyTotal,
      dueTotalAmount,
      repatriateReserveTotal,
      remainingCashToComplete,
      netToSavings,
      validatedTx: validatedTx ?? null,
      existingSavingsTransfer,
    };
  }, [smoothedItems, data.accounts, data.transactions, selectedYear, selectedMonth, yearMonth]);
  const activeCommitments = useMemo(
    () => data.commitments.filter((c) => c.status === "active" && getMonthlyCommitmentCost(c) > 0),
    [data.commitments]
  );

  // Source unique de vérité calendrier pour les engagements du mois affiché
  const commitmentsForSelectedMonth = useMemo(() => {
    return activeCommitments.map((com) => {
      const schedule = buildCommitmentSchedule(com);
      const monthSlots = schedule.byYearMonth.get(yearMonth) ?? [];
      const regularSlot = monthSlots.find((s) => !s.isBalloon) ?? null;
      const balloonSlot = monthSlots.find((s) => s.isBalloon) ?? null;
      return {
        com,
        schedule,
        regularSlot,
        balloonSlot,
        costForMonth: regularSlot ? regularSlot.amount : 0,
      };
    });
  }, [activeCommitments, yearMonth]);

  const monthlyStats = useMemo(() => {
    let fixedBillsTotal = 0;
    let commitmentsTotal = 0;
    let remainingDue = 0;
    let paidCount = 0;
    let totalCount = 0;

    for (const bill of monthlyBills) {
      totalCount++;
      fixedBillsTotal += bill.amount;
      if (bill.paid_months.includes(yearMonth)) {
        paidCount++;
      } else {
        remainingDue += bill.amount;
      }
    }

    for (const { com, costForMonth } of commitmentsForSelectedMonth) {
      if (costForMonth <= 0) continue;
      totalCount++;
      commitmentsTotal += costForMonth;
      if (com.paid_months.includes(yearMonth)) {
        paidCount++;
      } else {
        remainingDue += costForMonth;
      }
    }

    const totalDue = round2(fixedBillsTotal + commitmentsTotal);
    const smoothedMonthlyEffort = round2(
      smoothedItems.reduce((s, i) => s + toMonthlyAmount(i.amount, i.frequency), 0)
    );
    const permanentMonthly = round2(fixedBillsTotal + smoothedMonthlyEffort);
    const totalCountedMonthly = round2(permanentMonthly + commitmentsTotal);

    return {
      totalDue,
      fixedBillsTotal: round2(fixedBillsTotal),
      commitmentsTotal: round2(commitmentsTotal),
      remainingDue: round2(remainingDue),
      paidCount,
      totalCount,
      smoothedMonthlyEffort,
      permanentMonthly,
      permanentAnnual: round2(permanentMonthly * 12),
      totalCountedMonthly,
    };
  }, [monthlyBills, commitmentsForSelectedMonth, smoothedItems, yearMonth]);

  const openCreateSheet = (presetKind: RecurringKind) => {
    const defaultMain = data.accounts.find((a) => a.role === "main")?.id ?? data.accounts[0]?.id ?? "";
    setEditingItem(null);
    setKind(presetKind);
    setTitle("");
    setAmountStr("");
    setFrequency(presetKind === "smoothed_provision" ? "annual" : "monthly");
    setAccountId(defaultMain);
    setDueDay(presetKind === "income" ? "1" : "15");
    setNextDueDate("");
    setProvisionedStr("0");
    setCategory(presetKind === "income" ? "Revenus" : "Impôts & Admin");
    setTaxCategory("");
    setLoanEnd("");
    setTrackedOnly(false);
    setNotes("");
    setSheetOpen(true);
  };

  const openEditSheet = (item: RecurringItem) => {
    const defaultMain = data.accounts.find((a) => a.role === "main")?.id ?? data.accounts[0]?.id ?? "";
    setEditingItem(item);
    setKind(item.kind);
    setTitle(item.title);
    setAmountStr(String(item.amount));
    setFrequency(item.frequency);
    setAccountId(item.account_id ?? defaultMain);
    setDueDay(String(item.due_day));
    setNextDueDate(item.next_due_date ?? "");
    setProvisionedStr(String(item.provisioned_so_far));
    setCategory(item.category);
    setTaxCategory(item.tax_category ?? "");
    setLoanEnd(item.loan_end_month ?? "");
    setTrackedOnly(Boolean(item.tracked_only));
    setNotes(item.notes);
    setSheetOpen(true);
  };

  const currentYearMonth = getLocalYearMonth();
  const isFutureMonth = yearMonth > currentYearMonth;

  const handleMarkPastDue = async () => {
    if (isFutureMonth) return;
    // In a month that is over, every bill has passed.
    const lastPassedDay = yearMonth < currentYearMonth ? 31 : new Date().getDate();
    for (const bill of monthlyBills) {
      if (bill.due_day <= lastPassedDay && !bill.paid_months.includes(yearMonth)) {
        await onToggleRecurringPaid(bill.id, yearMonth, syncBalanceOnCheck);
      }
    }
  };

  const handleMarkPaidWithUndo = async (id: string) => {
    const meta = await onMarkProvisionPaid(id);
    if (meta) {
      setUndoBanner(meta);
    }
  };

  const handleUndoNow = async () => {
    if (!undoBanner) return;
    const copy = undoBanner;
    setUndoBanner(null);
    await onUndoMarkProvisionPaid(copy);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(amountStr);
    const prov = Math.max(0, parseAmount(provisionedStr) || 0);
    if (!title.trim()) return;
    if (!Number.isFinite(amount) || amount <= 0) {
      reportInvalidAmount(e.currentTarget as HTMLFormElement, amountStr);
      return;
    }
    if (kind === "smoothed_provision" && provisionedStr.trim() && !(parseAmount(provisionedStr) >= 0)) {
      reportInvalidAmount(e.currentTarget as HTMLFormElement, provisionedStr);
      return;
    }

    const parsedDueDay = Math.min(31, Math.max(1, Number(dueDay) || 1));
    const effectiveFrequency: Frequency = kind === "fixed_bill" ? "monthly" : frequency;
    const effectiveAccountId =
      accountId || data.accounts.find((a) => a.role === "main")?.id || null;

    setSaving(true);
    try {
      let saved = false;
      if (editingItem) {
        saved = await onUpdateRecurring({
          id: editingItem.id,
          title: title.trim(),
          amount,
          frequency: effectiveFrequency,
          account_id: effectiveAccountId,
          due_day: parsedDueDay,
          provisioned_so_far: kind === "smoothed_provision" ? prov : 0,
          next_due_date: nextDueDate || null,
          loan_end_month: kind === "fixed_bill" ? loanEnd || null : null,
          tracked_only: kind === "fixed_bill" && Boolean(loanEnd) && trackedOnly,
          category,
          tax_category: taxCategory || null,
          notes: notes.trim(),
        });
      } else {
        const savId = data.accounts.find((a) => a.role === "savings")?.id ?? null;
        saved = await onCreateRecurring({
          title: title.trim(),
          kind,
          amount,
          frequency: effectiveFrequency,
          account_id: effectiveAccountId,
          provision_account_id: kind === "smoothed_provision" ? savId : null,
          provisioned_so_far: kind === "smoothed_provision" ? prov : 0,
          due_day: parsedDueDay,
          next_due_date: nextDueDate || null,
          loan_end_month: kind === "fixed_bill" ? loanEnd || null : null,
          tracked_only: kind === "fixed_bill" && Boolean(loanEnd) && trackedOnly,
          category,
          tax_category: taxCategory || null,
          notes: notes.trim(),
        });
      }
      if (saved) setSheetOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const previewMonthly = useMemo(() => {
    const a = parseAmount(amountStr);
    if (!Number.isFinite(a) || a <= 0) return null;
    const effFreq: Frequency = kind === "fixed_bill" ? "monthly" : frequency;
    return toMonthlyAmount(a, effFreq);
  }, [amountStr, frequency, kind]);

  return (
    <div className="space-y-4 pb-6">
      {/* Bandeau Toast d'annulation après "Marquer payée" */}
      {undoBanner && (
        <div className="animate-sheet flex items-center justify-between gap-3 rounded-[18px] border border-[var(--gold)]/40 bg-[var(--gold-soft)] px-4 py-3 text-[13px]">
          <div className="min-w-0">
            <p className="truncate font-semibold text-[var(--gold)]">
              « {undoBanner.title} » marquée payée
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Cagnotte remise à 0 et prochaine échéance avancée.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndoNow}
              className="flex items-center gap-1 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-black transition active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Annuler
            </button>
            <button
              type="button"
              onClick={() => setUndoBanner(null)}
              className="rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {/* En-tête + Navigateur de mois Apple Glass */}
      <div className="flex items-center justify-between gap-2">
        <div className="apple-card flex items-center gap-1 rounded-full px-2 py-1">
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
          onClick={() => openCreateSheet("fixed_bill")}
          className="apple-btn-primary flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" /> Ajouter
        </button>
      </div>

      {/* Carte Héro CE MOIS — Encore à payer + Anneau de progression Apple */}
      <section className="apple-hero p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              Ce mois · Encore à payer
            </p>
            <p className="display-figure display-figure-gradient mt-1.5 text-[38px] font-bold leading-none">
              {formatEur(monthlyStats.remainingDue)}
            </p>
            <p className="mt-2 text-[13px] text-[var(--text-secondary)] tabular-nums">
              Total du mois : <strong className="text-[var(--text-primary)]">{formatEur(monthlyStats.totalDue)}</strong>
              {" · "}+{formatEur(monthlyStats.smoothedMonthlyEffort)} lissés
            </p>
          </div>

          {/* Anneau de pointage style Apple Fitness */}
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="7"
              />
              <circle
                cx="40"
                cy="40"
                r="32"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${
                  (monthlyStats.paidCount / Math.max(1, monthlyStats.totalCount)) * (2 * Math.PI * 32)
                } ${2 * Math.PI * 32}`}
                className="transition-all duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-[14px] font-bold tabular-nums">
                {monthlyStats.paidCount}/{monthlyStats.totalCount}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[var(--text-muted)]">
                pointées
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
          <p className="text-[12px] text-[var(--text-secondary)]">
            Touche une pastille pour pointer tes paiements.
          </p>
          <button
            type="button"
            disabled={isFutureMonth}
            onClick={handleMarkPastDue}
            className="disabled:opacity-50 flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] active:scale-95"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Pointer passées
          </button>
        </div>
      </section>

      {/* Section 1 : Rentrées multi-sources (Salaire, Solidaris, Ethias, etc.) */}
      <section className="apple-card overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold">Rentrées mensuelles</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {incomes.length > 0
                ? `${incomes.length} source${incomes.length > 1 ? "s" : ""} · ${incomes.filter((i) => i.paid_months.includes(yearMonth)).length}/${incomes.length} pointée${incomes.length > 1 ? "s" : ""} reçue${incomes.length > 1 ? "s" : ""} ce mois`
                : "Cumule plusieurs sources (salaire, Solidaris, Ethias…)"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="text-[14px] font-bold text-[var(--green)] tabular-nums">
              +{formatEur(incomes.reduce((s, i) => s + toMonthlyAmount(i.amount, i.frequency), 0))}
            </span>
            <button
              type="button"
              onClick={() => openCreateSheet("income")}
              className="flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
            >
              <Plus className="h-3 w-3" /> Source
            </button>
          </div>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {incomes.length === 0 ? (
            <div className="px-4 py-5 text-center text-[13px] text-[var(--text-secondary)]">
              Aucune rentrée configurée. Ajoute tes sources (salaire, mutuelle, indemnités…).
            </div>
          ) : (
            incomes.map((inc) => {
              const isReceived = inc.paid_months.includes(yearMonth);
              const isCurrentMonthView =
                selectedYear === now.getFullYear() && selectedMonth === now.getMonth();
              const isEarlyReceived = isReceived && isCurrentMonthView && now.getDate() < inc.due_day;
              const targetAcc = data.accounts.find((a) => a.id === inc.account_id);
              const monthlyEq = toMonthlyAmount(inc.amount, inc.frequency);
              return (
                <div key={inc.id} className="flex items-center gap-3 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => onToggleRecurringPaid(inc.id, yearMonth)}
                    aria-label={`Pointer ${inc.title} comme reçue`}
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                      isReceived
                        ? "border-[var(--green)] bg-[var(--green)] text-black"
                        : "border-[var(--border-strong)] bg-transparent"
                    }`}
                  >
                    {isReceived && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>

                  <div
                    className="min-w-0 flex-1 cursor-pointer"
                    onClick={() => onToggleRecurringPaid(inc.id, yearMonth)}
                  >
                    <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium">
                      <span className="truncate">{inc.title}</span>
                      {isReceived ? (
                        <span className="shrink-0 rounded-full bg-[var(--green)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--green)]">
                          {isEarlyReceived ? "Pointée reçue" : "Reçue"}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                          Prévue le {inc.due_day}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[12px] text-[var(--text-secondary)]">
                      {isReceived ? `Prévue le ${inc.due_day}` : `Jour ${inc.due_day}`} ·{" "}
                      {FREQUENCY_LABELS[inc.frequency]}
                      {targetAcc ? ` · ${targetAcc.name}` : ""}
                      {inc.notes ? ` · ${inc.notes}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <div className="text-right">
                      <span className="block whitespace-nowrap text-[14px] font-semibold text-[var(--green)] tabular-nums">
                        +{formatEur(inc.amount)}
                      </span>
                      {inc.frequency !== "monthly" && (
                        <span className="block whitespace-nowrap text-[10px] text-[var(--text-muted)] tabular-nums">
                          {formatEur(monthlyEq)}/mois
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditSheet(inc)}
                      aria-label={`Modifier ${inc.title}`}
                      title={`Modifier ${inc.title}`}
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {confirmDeleteId === inc.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void onDeleteRecurring(inc.id);
                        }}
                        className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[10.5px] font-bold text-white"
                      >
                        Confirmer
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(inc.id);
                          setTimeout(() => setConfirmDeleteId((cur) => (cur === inc.id ? null : cur)), 4000);
                        }}
                        aria-label={`Supprimer ${inc.title}`}
                        title={`Supprimer ${inc.title}`}
                        className="p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Section 2 : Factures mensuelles pointables */}
      <section id="section-factures-mensuelles" className="apple-card scroll-mt-24 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <h3 className="text-[14px] font-semibold">Factures mensuelles</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {monthlyBills.filter((b) => !b.paid_months.includes(yearMonth)).length} à payer sur{" "}
              {monthlyBills.length}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSyncBalancePref}
              title="Si actif, pointer une facture débite automatiquement le compte lié (sans doublon si déjà importée par CSV/PDF)."
              className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition active:scale-95 ${
                syncBalanceOnCheck
                  ? "border-[var(--brand)]/40 bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
              }`}
            >
              {syncBalanceOnCheck ? "Débit solde auto : ON" : "Débit solde auto : OFF"}
            </button>
            <span className="text-[14px] font-semibold tabular-nums">
              {formatEur(monthlyBills.reduce((s, b) => s + b.amount, 0))}
            </span>
          </div>
        </div>

        {billSyncNotice && (
          <div className="border-b border-[var(--brand)]/25 bg-[var(--brand-soft)]/50 px-4 py-2 text-[11.5px] font-medium text-[var(--brand-strong)]">
            {billSyncNotice}
          </div>
        )}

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
                  onClick={() => void handleToggleBillWithNotice(bill)}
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
                  onClick={() => void handleToggleBillWithNotice(bill)}
                >
                  <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium">
                    <span
                      className={`truncate ${
                        isPaid ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {bill.title}
                    </span>
                    {isPaid && (
                      <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-strong)]">
                        Payée
                      </span>
                    )}
                  </p>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Jour {bill.due_day} · Mensuel
                    {bill.tax_category ? " · Déductible" : ""}
                  </p>
                  {bill.loan_end_month && (
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {describeLoan(bill, currentYearMonth, true)}
                    </p>
                  )}
                  <LoanMissedMonths loan={bill} />
                </div>

                <span
                  className={`shrink-0 whitespace-nowrap text-[14px] font-semibold tabular-nums ${
                    isPaid ? "text-[var(--text-secondary)]" : "text-[var(--text-primary)]"
                  }`}
                >
                  {formatEur(bill.amount)}
                </span>

                <button
                  type="button"
                  onClick={() => openEditSheet(bill)}
                  aria-label={`Modifier ${bill.title}`}
                  title={`Modifier ${bill.title}`}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {confirmDeleteId === bill.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(null);
                      void onDeleteRecurring(bill.id);
                    }}
                    className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[10.5px] font-bold text-white"
                  >
                    Confirmer
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(bill.id);
                      setTimeout(() => setConfirmDeleteId((cur) => (cur === bill.id ? null : cur)), 4000);
                    }}
                    aria-label={`Supprimer ${bill.title}`}
                    title={`Supprimer ${bill.title}`}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <TrackedLoansSection
        loans={data.trackedLoans ?? []}
        yearMonth={yearMonth}
        onToggle={(id) => void onToggleRecurringPaid(id, yearMonth, false)}
        onEdit={openEditSheet}
        onDelete={(id) => void onDeleteRecurring(id)}
      />

      {/* Section 3 : Engagements du mois (SPF Finances, etc.) — synchronisés sur l'échéancier unique */}
      {commitmentsForSelectedMonth.some((c) => c.costForMonth > 0 || c.balloonSlot) && (
        <section className="apple-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
            <h3 className="text-[14px] font-semibold">Engagements du mois</h3>
            <span className="whitespace-nowrap text-[13px] font-semibold text-[var(--gold)] tabular-nums">
              {formatEur(monthlyStats.commitmentsTotal)}
            </span>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {commitmentsForSelectedMonth
              .filter((entry) => entry.costForMonth > 0 || entry.balloonSlot)
              .map(({ com, schedule, balloonSlot, costForMonth }) => {
                const isPaid = com.paid_months.includes(yearMonth);
                const phase = getActivePhase(com);
                return (
                  <div key={com.id} className="flex items-center gap-3 px-4 py-3">
                    {costForMonth > 0 && (
                      <button
                        type="button"
                        onClick={() => onToggleCommitmentPaid(com.id, yearMonth)}
                        aria-label={`Pointer ${com.title}`}
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition active:scale-90 ${
                          isPaid
                            ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                            : "border-[var(--border-strong)]"
                        }`}
                      >
                        {isPaid && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-[14px] font-medium">
                        <span className="truncate">{com.title}</span>
                        {isPaid && costForMonth > 0 && (
                          <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--brand-strong)]">
                            Payée
                          </span>
                        )}
                        {balloonSlot?.renegotiationPlanned && (
                          <span className="shrink-0 rounded-full border border-[var(--gold)]/40 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--gold)]">
                            Renégociation prévue
                          </span>
                        )}
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)]">
                        {com.creditor}
                        {schedule.regularCount > 0
                          ? ` · Mensualité ${schedule.regularPaid}/${schedule.regularCount}${
                              schedule.hasBalloon
                                ? ` (${schedule.totalPaid}/${schedule.totalInstallments} échéances)`
                                : ""
                            }`
                          : phase
                            ? ` · Échéance ${phase.months_paid}/${phase.months_count}`
                            : ""}
                        {schedule.lastRegularMonthLabel ? ` · jusqu'en ${schedule.lastRegularMonthLabel}` : ""}
                      </p>
                      {balloonSlot && (
                        <p className="mt-0.5 text-[11.5px] font-medium text-[var(--gold)]">
                          Solde final prévu : {formatEur(balloonSlot.amount)} (à renégocier avant échéance)
                        </p>
                      )}
                    </div>
                    {costForMonth > 0 && (
                      <span className="shrink-0 whitespace-nowrap text-[14px] font-semibold text-[var(--gold)] tabular-nums">
                        {formatEur(costForMonth)}
                      </span>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Section 4 : Lissage des factures non mensuelles (Trimestriel / Annuel) */}
      <section id="section-provisions-lissees" className="apple-card scroll-mt-24 overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
            <div>
              <h3 className="text-[14px] font-semibold">Provisions lissées (Épargne)</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Effort mensuel :{" "}
                <strong className="text-[var(--brand-strong)] tabular-nums">
                  {formatEur(monthlyStats.smoothedMonthlyEffort)} / mois
                </strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCreateSheet("smoothed_provision")}
            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--brand-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" /> Taxe / charge
          </button>
        </div>

        {/* Pilote Net Mensuel des Provisions Lissées (1 clic + compensation auto les mois d'échéance) */}
        {smoothedItems.length > 0 && smoothingMonthPlan.mainAcc && smoothingMonthPlan.savingsAcc && (
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-control)]/55 px-4 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
                <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                  Mouvement net conseillé · {monthLabel}
                </p>
              </div>
              {smoothingMonthPlan.validatedTx ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--green-soft)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--green)]">
                  <Check className="h-3 w-3" /> Validé ce mois ({formatEur(smoothingMonthPlan.validatedTx.amount)})
                </span>
              ) : (
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]">
                  Confirmation manuelle
                </span>
              )}
            </div>

            {smoothingMonthPlan.dueItems.length > 0 ? (
              <div className="mt-2.5 space-y-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)]/75 p-3 text-[12px] tabular-nums">
                <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                  <span>
                    Autres charges à lisser ({smoothingMonthPlan.ongoingItems.length})
                  </span>
                  <strong className="text-[var(--text-primary)]">
                    +{formatEur(smoothingMonthPlan.ongoingMonthlyTotal)}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-2 text-[var(--text-secondary)]">
                  <span className="truncate">
                    Échéance ce mois : {smoothingMonthPlan.dueItems.map((i) => i.title).join(", ")} (
                    {formatEur(smoothingMonthPlan.dueTotalAmount)})
                  </span>
                  <strong className="shrink-0 text-[var(--gold)]">
                    −{formatEur(smoothingMonthPlan.repatriateReserveTotal)} en épargne
                  </strong>
                </div>
                {smoothingMonthPlan.remainingCashToComplete > 0.01 && (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Les {formatEur(smoothingMonthPlan.remainingCashToComplete)} restants pour payer la
                    facture restent directement sur {smoothingMonthPlan.mainAcc.name} (sans aller-retour
                    inutile vers l&apos;épargne).
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                Aucune échéance lissée en {monthLabel}. Confirme ton virement mensuel de{" "}
                <strong className="tabular-nums text-[var(--text-primary)]">
                  {formatEur(smoothingMonthPlan.ongoingMonthlyTotal)}
                </strong>{" "}
                ({smoothingMonthPlan.mainAcc.name} → {smoothingMonthPlan.savingsAcc.name}) pour mettre
                à jour tes soldes et tes {smoothingMonthPlan.ongoingItems.length} jauges en 1 clic.
              </p>
            )}

            {provActionNotice && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[11px] border border-[var(--brand)]/30 bg-[var(--brand-soft)]/60 px-3 py-2 text-[11.5px] font-medium text-[var(--brand-strong)]">
                <span>{provActionNotice}</span>
                <button
                  type="button"
                  onClick={() => setProvActionNotice(null)}
                  aria-label="Fermer le message"
                  className="shrink-0 opacity-70 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Alerte si un virement épargne existe déjà ce mois-ci (évite le double débit) */}
            {!smoothingMonthPlan.validatedTx && smoothingMonthPlan.existingSavingsTransfer && (
              <div className="mt-2.5 flex items-start gap-2 rounded-[12px] border border-[var(--gold)]/45 bg-[var(--gold-soft)]/70 p-2.5 text-[11.5px] leading-snug text-[var(--text-primary)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
                <div>
                  <strong className="font-semibold text-[var(--gold)]">
                    Virement épargne déjà détecté ce mois :
                  </strong>{" "}
                  « {smoothingMonthPlan.existingSavingsTransfer.title} » (
                  <strong className="tabular-nums">
                    {formatEur(smoothingMonthPlan.existingSavingsTransfer.amount)}
                  </strong>{" "}
                  le {formatShortDate(smoothingMonthPlan.existingSavingsTransfer.occurred_on)}). Si
                  tes provisions sont déjà comprises dans tes soldes, choisis l&apos;option{" "}
                  <strong>« Déjà inclus dans mes soldes »</strong> pour éviter un double débit.
                </div>
              </div>
            )}

            {/* État déjà validé ce mois : bloque tout double-clic et offre l'annulation propre */}
            {smoothingMonthPlan.validatedTx ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[13px] border border-[var(--green)]/35 bg-[var(--green-soft)] px-3.5 py-2.5 text-[12px]">
                <div className="flex min-w-0 items-center gap-2 text-[var(--green)]">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">
                      Provisions {monthLabel} validées ({formatEur(smoothingMonthPlan.validatedTx.amount)})
                    </p>
                    <p className="text-[11px] opacity-85">
                      {/soldes?\s+(et\s+jauges\s+)?inchang|d[ée]j[àa]\s+inclus/i.test(
                        smoothingMonthPlan.validatedTx.notes
                      )
                        ? "Pointé comme déjà fait en banque · soldes laissés inchangés"
                        : `Enregistré le ${formatShortDate(smoothingMonthPlan.validatedTx.occurred_on)} · soldes & jauges à jour`}
                    </p>
                  </div>
                </div>
                {onUndoMonthlyProvisions &&
                  isWithinUndoWindow(smoothingMonthPlan.validatedTx.created_at, currentTime) && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {confirmUndoProvId === smoothingMonthPlan.validatedTx.id ? (
                      <>
                        <button
                          type="button"
                          disabled={busyProvTransfer}
                          onClick={async () => {
                            const tx = smoothingMonthPlan.validatedTx;
                            if (!tx) return;
                            setBusyProvTransfer(true);
                            try {
                              const snap = provUndoSnapshots[tx.id];
                              const wasNoBalance =
                                /soldes?\s+(et\s+jauges\s+)?inchang|d[ée]j[àa]\s+inclus/i.test(
                                  tx.notes
                                );
                              const undone = await onUndoMonthlyProvisions({
                                transactionId: tx.id,
                                fundIds: snap?.fundIds,
                                repatRestores: snap?.repatRestores,
                              });
                              setConfirmUndoProvId(null);
                              if (!undone) return;
                              setProvActionNotice(
                                wasNoBalance
                                  ? `Pointage de ${monthLabel} annulé · tes soldes restent inchangés.`
                                  : `Validation de ${monthLabel} annulée · ${formatEur(tx.amount)} rétablis sur tes comptes et jauges.`
                              );
                            } finally {
                              setBusyProvTransfer(false);
                            }
                          }}
                          className="rounded-full bg-[var(--red)] px-2.5 py-1 text-[11px] font-bold text-white transition active:scale-95 disabled:opacity-60"
                        >
                          {busyProvTransfer ? "Annulation..." : "Oui, annuler"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmUndoProvId(null)}
                          className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                        >
                          Non
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUndoProvId(smoothingMonthPlan.validatedTx!.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--green)]/35 bg-[var(--bg-card)]/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--red)] hover:text-[var(--red)] active:scale-95"
                      >
                        <RotateCcw className="h-3 w-3" /> Annuler
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              onExecuteMonthlyProvisions &&
              Math.abs(smoothingMonthPlan.netToSavings) >= 0.01 && (
                <div className="mt-3">
                  {!confirmProvOpen ? (
                    <button
                      type="button"
                      disabled={busyProvTransfer}
                      onClick={() => {
                        setConfirmProvOpen(true);
                        setAlsoBumpGaugesOnAlreadyDone(false);
                        setProvActionNotice(null);
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-[13px] border border-[var(--brand)]/40 bg-[var(--brand-soft)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--brand-strong)] transition hover:border-[var(--brand)] active:scale-[0.99] disabled:opacity-60"
                    >
                      <CheckCheck className="h-4 w-4 shrink-0" />
                      {smoothingMonthPlan.netToSavings > 0
                        ? `Valider le virement net : ${formatEur(smoothingMonthPlan.netToSavings)} → ${smoothingMonthPlan.savingsAcc.name}`
                        : `Valider le rapatriement net : ${formatEur(Math.abs(smoothingMonthPlan.netToSavings))} → ${smoothingMonthPlan.mainAcc.name}`}
                    </button>
                  ) : (
                    <div className="space-y-3 rounded-[14px] border border-[var(--brand)]/40 bg-[var(--bg-card)] p-3.5 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                            Vérifie avant de valider ({monthLabel})
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                            Choisis si Ankora doit modifier tes soldes maintenant ou si ce virement
                            est déjà reflété dans ta banque.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setConfirmProvOpen(false)}
                          aria-label="Fermer la confirmation"
                          className="rounded-full p-1 text-[var(--text-muted)] hover:bg-[var(--bg-control)] hover:text-[var(--text-primary)]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Aperçu exact avant / après des soldes */}
                      {smoothingMonthPlan.sourceAcc && smoothingMonthPlan.targetAcc && (
                        <div className="space-y-1.5 rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-2.5 text-[11.5px] tabular-nums">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[var(--text-secondary)]">
                              {smoothingMonthPlan.sourceAcc.name}
                            </span>
                            <span>
                              {formatEur(smoothingMonthPlan.sourceAcc.balance)} →{" "}
                              <strong
                                className={
                                  smoothingMonthPlan.projectedSourceBalance < 0
                                    ? "text-[var(--red)]"
                                    : "text-[var(--text-primary)]"
                                }
                              >
                                {formatEur(smoothingMonthPlan.projectedSourceBalance)}
                              </strong>{" "}
                              <span className="text-[10.5px] text-[var(--red)]">
                                (−{formatEur(smoothingMonthPlan.absNet)})
                              </span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[var(--text-secondary)]">
                              {smoothingMonthPlan.targetAcc.name}
                            </span>
                            <span>
                              {formatEur(smoothingMonthPlan.targetAcc.balance)} →{" "}
                              <strong className="text-[var(--green)]">
                                {formatEur(smoothingMonthPlan.projectedTargetBalance)}
                              </strong>{" "}
                              <span className="text-[10.5px] text-[var(--green)]">
                                (+{formatEur(smoothingMonthPlan.absNet)})
                              </span>
                            </span>
                          </div>
                        </div>
                      )}

                      {smoothingMonthPlan.projectedSourceBalance < 0 && (
                        <div className="flex items-start gap-2 rounded-[10px] border border-[var(--red)]/40 bg-[var(--red)]/10 p-2.5 text-[11.5px] leading-snug text-[var(--red)]">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                          <span>
                            <strong>Attention au double débit :</strong> ce virement ferait passer{" "}
                            {smoothingMonthPlan.sourceAcc?.name} en négatif (
                            {formatEur(smoothingMonthPlan.projectedSourceBalance)}). Si tu as déjà
                            fait le virement en banque, clique sur{" "}
                            <strong>« Déjà inclus dans mes soldes »</strong> ci-dessous.
                          </span>
                        </div>
                      )}

                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={busyProvTransfer}
                          onClick={async () => {
                            if (!smoothingMonthPlan.sourceAcc || !smoothingMonthPlan.targetAcc) return;
                            setBusyProvTransfer(true);
                            try {
                              const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
                              const occurredOn =
                                yearMonth === currentYm
                                  ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
                                  : `${yearMonth}-01`;
                              const dueNames = smoothingMonthPlan.dueItems.map((i) => i.title).join(", ");
                              const fundIds = smoothingMonthPlan.ongoingItems.map((i) => i.id);
                              const repatIds = smoothingMonthPlan.dueItems.map((i) => i.id);
                              const meta = await onExecuteMonthlyProvisions({
                                title: smoothingMonthPlan.isOutToSavings
                                  ? dueNames
                                    ? `Provisions lissées nettes (${monthLabel})`
                                    : `Provisions lissées · ${monthLabel}`
                                  : `Rapatriement net · ${dueNames || monthLabel}`,
                                amount: smoothingMonthPlan.absNet,
                                fromAccountId: smoothingMonthPlan.sourceAcc.id,
                                toAccountId: smoothingMonthPlan.targetAcc.id,
                                fundProvisionIds: fundIds,
                                repatriateProvisionIds: repatIds,
                                skipBalanceUpdate: false,
                                occurredOn,
                                notes: dueNames
                                  ? `Provisions lissées ${monthLabel} · compensé avec ${dueNames}`
                                  : `Provisions lissées ${monthLabel} (+1 mois sur ${fundIds.length} charges)`,
                              });
                              if (meta?.transactionId) {
                                setProvUndoSnapshots((prev) => ({
                                  ...prev,
                                  [meta.transactionId!]: {
                                    fundIds,
                                    repatRestores: (meta.repatriatedSnapshots ?? []).map((s) => ({
                                      id: s.id,
                                      amount: s.previousProvisioned,
                                    })),
                                  },
                                }));
                              }
                              setConfirmProvOpen(false);
                              setProvActionNotice(
                                `Virement de ${formatEur(smoothingMonthPlan.absNet)} comptabilisé · soldes et jauges mis à jour (annulable en 1 clic).`
                              );
                            } finally {
                              setBusyProvTransfer(false);
                            }
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-[11px] bg-[var(--brand)] px-3.5 py-2.5 text-[12px] font-semibold text-white transition hover:opacity-95 active:scale-[0.99] disabled:opacity-60"
                        >
                          <CheckCheck className="h-4 w-4 shrink-0" />
                          {busyProvTransfer
                            ? "Enregistrement..."
                            : `Confirmer et mettre à jour mes soldes (−${formatEur(smoothingMonthPlan.absNet)})`}
                        </button>

                        <div className="rounded-[11px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/55 p-2.5">
                          <label className="mb-2 flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                            <input
                              type="checkbox"
                              checked={alsoBumpGaugesOnAlreadyDone}
                              onChange={(e) => setAlsoBumpGaugesOnAlreadyDone(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[var(--brand)]"
                            />
                            <span>Avancer aussi mes jauges de provisions (+1 mois)</span>
                          </label>
                          <button
                            type="button"
                            disabled={busyProvTransfer}
                            onClick={async () => {
                              if (!smoothingMonthPlan.sourceAcc || !smoothingMonthPlan.targetAcc) return;
                              setBusyProvTransfer(true);
                              try {
                                const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
                                const occurredOn =
                                  yearMonth === currentYm
                                    ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
                                    : `${yearMonth}-01`;
                                const fundIds = alsoBumpGaugesOnAlreadyDone
                                  ? smoothingMonthPlan.ongoingItems.map((i) => i.id)
                                  : [];
                                const repatIds = alsoBumpGaugesOnAlreadyDone
                                  ? smoothingMonthPlan.dueItems.map((i) => i.id)
                                  : [];
                                const meta = await onExecuteMonthlyProvisions({
                                  title: `Provisions lissées · ${monthLabel} (déjà viré)`,
                                  amount: smoothingMonthPlan.absNet,
                                  fromAccountId: smoothingMonthPlan.sourceAcc.id,
                                  toAccountId: smoothingMonthPlan.targetAcc.id,
                                  fundProvisionIds: fundIds,
                                  repatriateProvisionIds: repatIds,
                                  skipBalanceUpdate: true,
                                  occurredOn,
                                  notes: alsoBumpGaugesOnAlreadyDone
                                    ? `Provisions lissées ${monthLabel} · déjà inclus dans les soldes (+1 mois sur jauges)`
                                    : `Provisions lissées ${monthLabel} · déjà inclus dans les soldes (soldes et jauges inchangés)`,
                                });
                                if (meta?.transactionId) {
                                  setProvUndoSnapshots((prev) => ({
                                    ...prev,
                                    [meta.transactionId!]: {
                                      fundIds,
                                      repatRestores: (meta.repatriatedSnapshots ?? []).map((s) => ({
                                        id: s.id,
                                        amount: s.previousProvisioned,
                                      })),
                                    },
                                  }));
                                }
                                setConfirmProvOpen(false);
                                setProvActionNotice(
                                  alsoBumpGaugesOnAlreadyDone
                                    ? `${monthLabel} pointé sans toucher à tes soldes · jauges avancées de +1 mois.`
                                    : `${monthLabel} pointé comme déjà fait · tes soldes et jauges restent inchangés.`
                                );
                              } finally {
                                setBusyProvTransfer(false);
                              }
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 py-2 text-[11.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.99] disabled:opacity-60"
                          >
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--green)]" />
                            Déjà inclus dans mes soldes (pointer sans débiter)
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}

        <div className="divide-y divide-[var(--border-subtle)]">
          {smoothedItems.map((item) => {
            const monthly = toMonthlyAmount(item.amount, item.frequency);
            const pct = Math.min(100, Math.round((item.provisioned_so_far / Math.max(1, item.amount)) * 100));
            return (
              <div key={item.id} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold">{item.title}</p>
                    <p className="text-[12px] text-[var(--text-secondary)]">
                      {FREQUENCY_LABELS[item.frequency]} ({formatEur(item.amount)}) · Échéance{" "}
                      {formatShortDate(item.next_due_date)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[12px] font-semibold text-[var(--brand-strong)] tabular-nums">
                    {formatEur(monthly)} / mois
                  </span>
                </div>

                {/* Jauge de provisionnement */}
                <div>
                  <div className="mb-1 flex justify-between text-[12px] tabular-nums">
                    <span className="text-[var(--text-secondary)]">
                      Provisionné :{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatEur(item.provisioned_so_far)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {pct} % sur {formatEur(item.amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${
                        pct >= 100 ? "bg-[var(--green)]" : "bg-[var(--brand)]"
                      }`}
                    />
                  </div>
                </div>

                {/* Contrôles complets : -1 mois, +1 mois, Marquer payée, Modifier, Supprimer */}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={item.provisioned_so_far <= 0}
                    onClick={() => {
                      setUndoBanner(null);
                      onUnfundProvisionMonth(item.id);
                    }}
                    aria-label="Retirer un mois"
                    className="flex items-center gap-1 rounded-[10px] bg-[var(--bg-control)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition active:scale-95 disabled:opacity-40"
                  >
                    <Minus className="h-3 w-3" /> 1 mois
                  </button>

                  <button
                    type="button"
                    disabled={item.provisioned_so_far >= item.amount}
                    onClick={() => {
                      setUndoBanner(null);
                      onFundProvisionMonth(item.id);
                    }}
                    className="flex items-center gap-1 rounded-[10px] bg-[var(--bg-control)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition active:scale-95 disabled:opacity-40"
                  >
                    <Plus className="h-3 w-3 text-[var(--brand-strong)]" /> 1 mois ({formatEur(monthly)})
                  </button>

                  <button
                    type="button"
                    onClick={() => handleMarkPaidWithUndo(item.id)}
                    className="rounded-[10px] bg-[var(--brand-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
                  >
                    Marquer payée
                  </button>

                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditSheet(item)}
                      aria-label="Modifier cette taxe"
                      className="rounded-full bg-[var(--bg-control)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <ConfirmDeleteButton
                      label="Supprimer cette taxe"
                      onConfirm={() => onDeleteRecurring(item.id)}
                      className="rounded-full bg-[var(--bg-control)] p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                    />
                  </div>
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
            <span className="text-[var(--text-secondary)]">Échéances d&apos;engagement (temporaires)</span>
            <span className="whitespace-nowrap font-medium text-[var(--gold)] tabular-nums">
              {formatEur(monthlyStats.commitmentsTotal)}
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
            <div className="min-w-0">
              <p className="font-semibold">Total engagé ce mois</p>
              <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                Charges récurrentes : {formatEur(monthlyStats.permanentAnnual)} / an
                {monthlyStats.commitmentsTotal > 0 && (() => {
                  const endLabels = commitmentsForSelectedMonth
                    .filter((e) => e.costForMonth > 0 && e.schedule.lastRegularMonthLabel)
                    .map((e) => e.schedule.lastRegularMonthLabel);
                  const endTxt = endLabels.length > 0 ? ` jusqu'en ${endLabels[0]}` : "";
                  return ` · Engagements temporaires non annualisés${endTxt}`;
                })()}
              </p>
            </div>
            <span className="shrink-0 whitespace-nowrap text-[18px] font-bold tabular-nums">
              {formatEur(monthlyStats.totalCountedMonthly)}
            </span>
          </div>
        </div>
      </section>

      {/* BottomSheet d'ajout OU d'édition complète — harmonisé Apple Liquid Glass */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingItem ? `Modifier « ${editingItem.title} »` : "Ajouter un flux récurrent"}
        subtitle={
          editingItem
            ? "Ajuste le montant, la date d'échéance ou la cagnotte provisionnée"
            : "Rentrée, facture mensuelle ou charge à lisser"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editingItem && (
            <div className="apple-segmented grid grid-cols-3 text-[12px] font-semibold">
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
                  className={`rounded-[12px] py-2 transition ${
                    kind === opt.id
                      ? "apple-segmented-active"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* Zone Montant héro Apple */}
          <div className="apple-hero p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {kind === "smoothed_provision"
                ? "Montant de la facture (cycle complet)"
                : kind === "income"
                  ? "Montant de la rentrée"
                  : "Montant mensuel"}
            </p>
            <div className="mt-1 flex items-center justify-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="0,00"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="display-figure w-44 bg-transparent text-center text-[38px] font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <span className="text-[22px] font-semibold text-[var(--text-muted)]">€</span>
            </div>

            {kind === "smoothed_provision" && previewMonthly !== null && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3 py-1 text-[12px] font-semibold text-[var(--brand-strong)]">
                <Sparkles className="h-3.5 w-3.5" />
                Effort lissé : <span className="tabular-nums">{formatEur(previewMonthly)} / mois</span>
              </div>
            )}

            {kind === "income" && frequency !== "monthly" && previewMonthly !== null && (
              <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-3 py-1 text-[12px] font-semibold text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                Équivalent mensuel : <span className="tabular-nums">+{formatEur(previewMonthly)} / mois</span>
              </div>
            )}
          </div>

          {/* Carte Identification & Rythme */}
          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                {kind === "income" ? "Source de rentrée" : "Nom"}
              </label>
              <input
                type="text"
                required
                placeholder={
                  kind === "smoothed_provision"
                    ? "Ex. Taxe voiture, Assurance habitation..."
                    : kind === "income"
                      ? "Ex. Solidaris, Ethias, Salaire net..."
                      : "Ex. Loyer, Internet..."
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            {kind === "income" && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">
                  Organismes & sources fréquentes (Belgique · 1 tap)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {BELGIAN_INCOME_PRESETS.map((preset) => {
                    const selected = title.trim().toLowerCase() === preset.label.toLowerCase();
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setTitle(preset.label);
                          setCategory(preset.category);
                        }}
                        className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition active:scale-95 ${
                          selected
                            ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                        }`}
                      >
                        <IncomePresetIcon kind={preset.iconKind} className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
                        <span>{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {kind === "smoothed_provision" ? (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Fréquence de facturation
                </label>
                <AppleSelect
                  value={frequency}
                  onChange={(v) => setFrequency(v as Frequency)}
                  options={[
                    { value: "annual", label: "Annuel (÷ 12 mois)" },
                    { value: "semiannual", label: "Semestriel (÷ 6 mois)" },
                    { value: "quarterly", label: "Trimestriel (÷ 3 mois)" },
                  ]}
                />
              </div>
            ) : (
              <div className="space-y-3">
                {kind === "income" && (
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                      Fréquence de versement
                    </label>
                    <AppleSelect
                      value={frequency}
                      onChange={(v) => setFrequency(v as Frequency)}
                      options={[
                        { value: "monthly", label: "Mensuel (chaque mois)" },
                        { value: "quarterly", label: "Trimestriel (÷ 3 mois)" },
                        { value: "semiannual", label: "Semestriel (÷ 6 mois)" },
                        { value: "annual", label: "Annuel (÷ 12 mois)" },
                      ]}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    {kind === "income" ? "Jour habituel de versement" : "Jour de prélèvement"}
                  </label>
                  <AppleDayOfMonthPicker
                    value={Number(dueDay) || 1}
                    onChange={(d) => setDueDay(String(d))}
                  />
                </div>

                {kind === "fixed_bill" && (
                  <LoanEndPicker
                    value={loanEnd}
                    onChange={setLoanEnd}
                    trackedOnly={trackedOnly}
                    onTrackedOnlyChange={setTrackedOnly}
                  />
                )}

                {kind === "income" && data.accounts.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                      Compte de réception
                    </label>
                    <AppleSelect
                      value={accountId}
                      onChange={setAccountId}
                      options={data.accounts.map((acc) => ({
                        value: acc.id,
                        label: acc.name,
                        hint: acc.institution || undefined,
                      }))}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Carte Provisionnement & Échéance (pour les charges lissées) */}
          {kind === "smoothed_provision" && (
            <div className="apple-card space-y-3.5 p-4">
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Prochaine date d&apos;échéance
                </label>
                <AppleDatePicker
                  value={nextDueDate}
                  onChange={setNextDueDate}
                  placeholder="Choisir la date d'échéance"
                  allowClear
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Montant déjà provisionné sur l&apos;épargne (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={provisionedStr}
                  onChange={(e) => setProvisionedStr(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[15px] font-semibold tabular-nums"
                />
              </div>
            </div>
          )}

          {/* Carte Catégorie, Fiscalité & Note */}
          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Catégorie
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Étiquette impôts (optionnel)
              </label>
              <AppleSelect
                value={taxCategory}
                onChange={setTaxCategory}
                options={[
                  { value: "", label: "Aucune étiquette fiscale" },
                  ...TAX_CATEGORIES.map((tc) => ({
                    value: tc.code,
                    label: tc.label,
                    hint: tc.taxOnWebCode,
                  })),
                ]}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Note ou indication
              </label>
              <input
                type="text"
                placeholder="Ex. Prélèvement automatique, référence..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="apple-btn-primary w-full rounded-[16px] py-3.5 text-[15px] font-semibold disabled:opacity-60"
          >
            {saving
              ? "Enregistrement..."
              : editingItem
                ? "Enregistrer les modifications"
                : kind === "fixed_bill" && loanEnd && trackedOnly ? "Ajouter au suivi" : "Ajouter au budget"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
