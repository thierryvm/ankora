"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowDownLeft,
  BellRing,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  CalendarRange,
  AlertTriangle,
  PiggyBank,
  CreditCard,
  Plus,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AnalyticsView } from "./AnalyticsView";
import { InfoTooltip } from "./InfoTooltip";
import { CategoryIcon, GoalIcon } from "./CategoryIcon";
import {
  buildCommitmentSchedule,
  classifyTransactionOrigin,
  computeAnnualProjection,
  computeGoalMonthlyPace,
  computeMonthlySummary,
  computeSavingsGoalsPlan,
  computeUpcomingAlerts,
  formatEur,
  formatShortDate,
  FREQUENCY_LABELS,
  getLocalYearMonth,
  round2,
} from "@/lib/budget";
import { computeLivePosition } from "@/lib/live-position";
import { getCategoryMeta } from "@/lib/smart-categories";
import {
  DAILY_TRANSFER_TITLE,
  findDailyTransfer,
  isTransferStillCurrent,
  isWithinUndoWindow,
} from "@/lib/transfer-undo";
import { useNow } from "@/lib/use-now";
import { parseAmount } from "@/lib/parse-amount";
import type { AnnualMonthProjection, BootstrapPayload } from "@/lib/types";

export interface TransferResultMeta {
  transactionId: string | null;
  fundAllProvisions: boolean;
  repatriateProvisionId?: string | null;
  repatriatedDeducted?: number;
}

interface OverviewTabProps {
  data: BootstrapPayload;
  onExecuteTransfer: (payload: {
    title: string;
    amount: number;
    fromAccountId: string | null;
    toAccountId: string | null;
    isProvision: boolean;
    fundAllProvisions: boolean;
    repatriateProvisionId?: string | null;
    notes: string;
  }) => Promise<TransferResultMeta | null>;
  /** Resolves to false when the server refused. */
  onUndoTransfer: (meta: TransferResultMeta) => Promise<boolean>;
  onOpenQuickExpense: () => void;
  onOpenSavingsSettings?: () => void;
  onOpenMonthlyHistory?: () => void;
  onSaveBudget?: (payload: {
    id?: string;
    category: string;
    monthly_limit: number;
    color: string;
  }) => Promise<void>;
  onDeleteBudget?: (id: string) => Promise<void>;
  transferMetaByKey: Record<string, TransferResultMeta>;
  onTransferMetaChange: (
    updater: (prev: Record<string, TransferResultMeta>) => Record<string, TransferResultMeta>
  ) => void;
  onNavigate: (tab: "overview" | "bills" | "accounts" | "commitments") => void;
  forceMonthlySignal?: number;
}

interface DonutSegment {
  label: string;
  shortLabel: string;
  value: number;
  color: string;
}

function BudgetDonutRing({
  segments,
  centerLabel,
  centerValue,
  activeIndex,
  onHoverIndex,
  onToggleIndex,
}: {
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
  activeIndex: number | null;
  onHoverIndex: (idx: number | null) => void;
  onToggleIndex: (idx: number) => void;
}) {
  const total = Math.max(
    1,
    segments.reduce((s, seg) => s + Math.max(0, seg.value), 0)
  );
  const radius = 43;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const activeSeg = activeIndex !== null ? segments[activeIndex] ?? null : null;
  const activePct = activeSeg ? Math.round((Math.max(0, activeSeg.value) / total) * 100) : null;

  return (
    <div
      className="relative flex h-32 w-32 shrink-0 items-center justify-center"
      onMouseLeave={() => onHoverIndex(null)}
    >
      <svg viewBox="0 0 116 116" className="h-full w-full -rotate-90 overflow-visible">
        <circle
          cx="58"
          cy="58"
          r={radius}
          fill="none"
          stroke="var(--bg-control-strong)"
          strokeWidth="10"
        />
        {segments.map((seg, i) => {
          const ratio = Math.max(0, seg.value) / total;
          const dash = Math.max(0, ratio * circumference - 2.5);
          const strokeDashoffset = -offset;
          offset += ratio * circumference;
          if (dash <= 0.5) return null;
          const isActive = activeIndex === i;
          const isDimmed = activeIndex !== null && !isActive;
          return (
            <circle
              key={seg.label}
              cx="58"
              cy="58"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={isActive ? 13 : 10}
              strokeLinecap="round"
              strokeDasharray={`${dash} ${circumference}`}
              strokeDashoffset={strokeDashoffset}
              opacity={isDimmed ? 0.28 : 1}
              style={{
                filter: isActive ? `drop-shadow(0 0 6px ${seg.color}99)` : undefined,
              }}
              onMouseEnter={() => onHoverIndex(i)}
              onClick={() => onToggleIndex(i)}
              role="button"
              tabIndex={0}
              aria-label={`${seg.label} : ${formatEur(seg.value)} (${Math.round(ratio * 100)} %)`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onToggleIndex(i);
                }
              }}
              className="cursor-pointer outline-none transition-all duration-200"
            />
          );
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
        {activeSeg ? (
          <>
            <span
              className="max-w-[74px] truncate text-[9.5px] font-bold uppercase tracking-wider"
              style={{ color: activeSeg.color }}
            >
              {activeSeg.shortLabel}
            </span>
            <span className="mt-0.5 text-[15px] font-bold leading-none tabular-nums text-[var(--text-primary)]">
              {activePct}%
            </span>
            <span className="mt-0.5 text-[9.5px] font-medium tabular-nums text-[var(--text-secondary)]">
              {Math.round(activeSeg.value)}{"\u00A0"}€
            </span>
          </>
        ) : (
          <>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              {centerLabel}
            </span>
            <span className="mt-0.5 text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
              {centerValue}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

export function OverviewTab({
  data,
  onExecuteTransfer,
  onUndoTransfer,
  onOpenQuickExpense,
  onOpenSavingsSettings,
  onOpenMonthlyHistory,
  onSaveBudget,
  onDeleteBudget,
  transferMetaByKey,
  onTransferMetaChange,
  onNavigate,
  forceMonthlySignal,
}: OverviewTabProps) {
  const [mode, setMode] = useState<"monthly" | "annual" | "analytics">("monthly");
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("ankora_overview_mode_v1");
      if (saved === "monthly" || saved === "annual" || saved === "analytics") {
        setMode(saved);
      }
    } catch {
      // Ignore
    }
  }, []);
  useEffect(() => {
    if (forceMonthlySignal && forceMonthlySignal > 0) {
      setMode("monthly");
      try {
        window.sessionStorage.setItem("ankora_overview_mode_v1", "monthly");
      } catch {
        // Ignore
      }
    }
  }, [forceMonthlySignal]);
  const handleModeChange = (next: "monthly" | "annual" | "analytics") => {
    setMode(next);
    try {
      window.sessionStorage.setItem("ankora_overview_mode_v1", next);
    } catch {
      // Ignore
    }
  };
  /** Loans sit beside the commitments; without that module, the bills show them. */
  const openLoans = () => {
    const modules = data.user?.enabled_modules;
    if (modules && !modules.commitments && !modules.taxes) return onNavigate("bills");
    try {
      window.sessionStorage.setItem("ankora_commitments_section_v1", "commitments");
    } catch {
      // Ignore
    }
    onNavigate("commitments");
  };
  const [selectedAnnualMonth, setSelectedAnnualMonth] = useState<AnnualMonthProjection | null>(null);
  const [busyTransfer, setBusyTransfer] = useState<string | null>(null);
  const [showSavingsBreakdown, setShowSavingsBreakdown] = useState(false);
  const [customSavingsStr, setCustomSavingsStr] = useState<string>("");
  const [editingSavingsAmount, setEditingSavingsAmount] = useState(false);
  const [hoveredDonutIdx, setHoveredDonutIdx] = useState<number | null>(null);
  const [pinnedDonutIdx, setPinnedDonutIdx] = useState<number | null>(null);
  const activeDonutIdx = hoveredDonutIdx ?? pinnedDonutIdx;

  const now = useNow();

  // Ne garder que les virements dont la transaction existe toujours en base
  // + détecter automatiquement un virement déjà validé ce mois (anti-doublon inter-onglets)
  const activeTransferMetaByKey = useMemo(() => {
    const ym = getLocalYearMonth();
    const txById = new Map(data.transactions.map((t) => [t.id, t]));
    const filtered: Record<string, TransferResultMeta> = {};
    for (const [k, meta] of Object.entries(transferMetaByKey)) {
      const tx = meta?.transactionId ? txById.get(meta.transactionId) : undefined;
      if (tx && isTransferStillCurrent(k, tx, ym, now)) filtered[k] = meta;
    }
    if (!filtered.daily) {
      const existingDailyTx = findDailyTransfer(data.transactions, ym);
      if (existingDailyTx) {
        filtered.daily = { transactionId: existingDailyTx.id, fundAllProvisions: false };
      }
    }
    if (!filtered.savings) {
      const existingProvTx = data.transactions.find(
        (tx) =>
          tx.kind === "transfer" &&
          tx.occurred_on.startsWith(ym) &&
          (tx.is_provision_transfer ||
            tx.category.toLowerCase().includes("provision") ||
            tx.notes.toLowerCase().includes("provisions lissées"))
      );
      if (existingProvTx) {
        filtered.savings = {
          transactionId: existingProvTx.id,
          fundAllProvisions: !/soldes\s+et\s+jauges\s+inchang/i.test(existingProvTx.notes),
        };
      }
    }
    return filtered;
  }, [transferMetaByKey, data.transactions, now]);

  const canUndoTransfer = (key: string) => {
    const id = activeTransferMetaByKey[key]?.transactionId;
    return isWithinUndoWindow(data.transactions.find((tx) => tx.id === id)?.created_at, now);
  };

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

  const upcomingAlerts = useMemo(
    () => computeUpcomingAlerts(data.recurringItems, data.commitments).slice(0, 3),
    [data.recurringItems, data.commitments]
  );

  const goalsPlan = useMemo(
    () => computeSavingsGoalsPlan(data.savingsGoals ?? []),
    [data.savingsGoals]
  );

  // Ventilation de l'épargne libre du mois entre projets datés et épargne libre restante
  const savingsBreakdown = useMemo(() => {
    const projectsBudget = round2(
      Math.min(summary.recommendedFreeSavings, goalsPlan.totalMonthlyNeeded)
    );
    const remainingFree = round2(Math.max(0, summary.recommendedFreeSavings - projectsBudget));
    const items = (data.savingsGoals ?? [])
      .map((g) => ({ goal: g, pace: computeGoalMonthlyPace(g) }))
      .filter((x) => x.pace.monthlyNeeded !== null && x.pace.monthlyNeeded > 0);
    return { projectsBudget, remainingFree, items };
  }, [summary.recommendedFreeSavings, goalsPlan.totalMonthlyNeeded, data.savingsGoals]);

  const mainAccount = data.accounts.find((a) => a.role === "main") ?? data.accounts[0];
  const savingsAccount = data.accounts.find((a) => a.role === "savings") ?? data.accounts.find((a) => a.id !== mainAccount?.id);
  const dailyAccounts = data.accounts.filter((a) => a.role === "daily");
  const cashAccounts = data.accounts.filter((a) => a.role === "cash");
  const dailyAccount = dailyAccounts[0] ?? null;

  // Calcul du VRAI disponible instantané à partir des soldes bancaires réels et des factures encore à passer ce mois-ci
  const currentYm = useMemo(() => getLocalYearMonth(), []);
  const livePosition = useMemo(() => computeLivePosition(data, currentYm), [data, currentYm]);

  const committedPct =
    summary.monthlyIncome > 0
      ? Math.round((summary.totalCommittedOutflows / summary.monthlyIncome) * 100)
      : 0;
  const recentExpenses = useMemo(
    () =>
      data.transactions
        .filter(
          (tx) =>
            tx.id.startsWith("offline-") ||
            tx.kind === "income" ||
            ["daily_expense", "cash_withdrawal"].includes(classifyTransactionOrigin(tx, data))
        )
        .slice(0, 5),
    [data]
  );

  const annualTotalFreeSavings = useMemo(
    () => annualProjection.reduce((s, m) => s + m.freeSavings, 0),
    [annualProjection]
  );

  const maxAnnualLiving = useMemo(
    () => Math.max(1, ...annualProjection.map((m) => m.remainingForDaily)),
    [annualProjection]
  );

  const effectiveSavingsAmount = useMemo(() => {
    if (!customSavingsStr.trim()) return summary.recommendedTransferToSavings;
    const parsed = parseAmount(customSavingsStr);
    return Number.isFinite(parsed) && parsed > 0
      ? round2(parsed)
      : summary.recommendedTransferToSavings;
  }, [customSavingsStr, summary.recommendedTransferToSavings]);

  const runTransfer = async (key: "savings" | "daily") => {
    setBusyTransfer(key);
    try {
      let meta: TransferResultMeta | null = null;
      if (key === "savings" && effectiveSavingsAmount > 0) {
        const coversProvisions =
          summary.monthlySmoothedProvisions > 0 &&
          effectiveSavingsAmount >= summary.monthlySmoothedProvisions - 0.01;
        const extraFree = round2(
          Math.max(0, effectiveSavingsAmount - summary.monthlySmoothedProvisions)
        );
        meta = await onExecuteTransfer({
          title: coversProvisions
            ? extraFree > 0
              ? "Virement provisions lissées & épargne"
              : "Virement provisions lissées du mois"
            : "Virement épargne (montant ajusté)",
          amount: effectiveSavingsAmount,
          fromAccountId: mainAccount?.id ?? null,
          toAccountId: savingsAccount?.id ?? null,
          isProvision: coversProvisions,
          fundAllProvisions: coversProvisions,
          notes: coversProvisions
            ? `Provisions ${formatEur(summary.monthlySmoothedProvisions)} + Épargne libre ${formatEur(extraFree)}`
            : `Virement ajusté manuellement (${formatEur(effectiveSavingsAmount)})`,
        });
      }
      if (key === "daily" && summary.recommendedTransferToDaily > 0) {
        meta = await onExecuteTransfer({
          title: `${DAILY_TRANSFER_TITLE} (${dailyAccount?.name ?? "Compte quotidien"})`,
          amount: summary.recommendedTransferToDaily,
          fromAccountId: mainAccount?.id ?? null,
          toAccountId: dailyAccount?.id ?? null,
          isProvision: false,
          fundAllProvisions: false,
          notes: "Reste à vivre mensuel après charges, lissage et épargne",
        });
      }
      if (meta) {
        onTransferMetaChange((prev) => ({ ...prev, [key]: meta! }));
      }
    } finally {
      setBusyTransfer(null);
    }
  };

  const undoTransferByKey = async (key: string) => {
    const meta = activeTransferMetaByKey[key];
    if (!meta) return;
    setBusyTransfer(key);
    try {
      if (!(await onUndoTransfer(meta))) return;
      onTransferMetaChange((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    } finally {
      setBusyTransfer(null);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Apple Segmented Control : Mensuel / Annuel / Analyse */}
      <div className="apple-segmented grid grid-cols-3 text-[12px] font-semibold sm:text-[13px]">
        <button
          type="button"
          onClick={() => handleModeChange("monthly")}
          className={`rounded-[12px] py-2 transition ${
            mode === "monthly" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Mensuel
        </button>
        <button
          type="button"
          onClick={() => handleModeChange("annual")}
          className={`rounded-[12px] py-2 transition ${
            mode === "annual" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Annuel (12 mois)
        </button>
        <button
          type="button"
          onClick={() => handleModeChange("analytics")}
          className={`rounded-[12px] py-2 transition ${
            mode === "analytics" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Analyse & Santé
        </button>
      </div>

      {mode === "analytics" ? (
        <AnalyticsView
          data={data}
          onSaveBudget={onSaveBudget}
          onDeleteBudget={onDeleteBudget}
          onOpenLoans={openLoans}
        />
      ) : mode === "monthly" ? (
        <>
          {/* HERO CARD — Disponible réel instantané isolé par compte */}
          <section className="apple-hero relative overflow-hidden p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor:
                        livePosition.totalRealAvailable >= 0 ? "var(--green)" : "var(--red)",
                    }}
                  />
                  Disponible réel aujourd&apos;hui
                </div>

                <p
                  className={`display-figure mt-2.5 text-[42px] font-bold leading-none sm:text-[46px] ${
                    livePosition.totalRealAvailable < 0
                      ? "text-[var(--red)]"
                      : "display-figure-gradient"
                  }`}
                >
                  {formatEur(livePosition.totalRealAvailable)}
                </p>

                <p className="mt-2.5 text-[13px] leading-snug text-[var(--text-secondary)]">
                  Solde réel de tes comptes courants (
                  <strong className="text-[var(--text-primary)]">
                    {formatEur(livePosition.currentAccountsTotal)}
                  </strong>
                  ) moins{" "}
                  <strong className="text-[var(--text-primary)]">
                    {formatEur(livePosition.remainingBillsThisMonth)}
                  </strong>{" "}
                  de factures encore à passer ce mois-ci.
                </p>

                {/* Détail isolé par compte courant (propre et sans coupure sur iPhone 14) */}
                <div className="mt-3.5 flex flex-col gap-2 text-[12px] sm:flex-row sm:flex-wrap sm:text-[11.5px]">
                  <div className="flex items-center justify-between gap-2.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 tabular-nums sm:inline-flex sm:justify-start sm:rounded-[11px] sm:px-2.5 sm:py-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: mainAccount?.color ?? "#C8102E" }}
                      />
                      <div className="min-w-0 sm:flex sm:items-center sm:gap-1.5">
                        <span
                          title={mainAccount?.name ?? "Principal"}
                          className="block font-medium leading-snug text-[var(--text-primary)]"
                        >
                          {mainAccount?.name ?? "Principal"}
                        </span>
                        <span className="block whitespace-nowrap text-[11.5px] font-medium text-[var(--text-secondary)] sm:hidden">
                          {formatEur(livePosition.mainBalance)} − {formatEur(livePosition.remainingBillsThisMonth)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-baseline gap-1.5">
                      <span className="whitespace-nowrap font-bold text-[var(--text-primary)] sm:font-semibold">
                        {formatEur(livePosition.mainFreeAfterBills)}
                      </span>
                      <span className="hidden whitespace-nowrap text-[var(--text-secondary)] sm:inline">
                        ({formatEur(livePosition.mainBalance)} − {formatEur(livePosition.remainingBillsThisMonth)})
                      </span>
                    </div>
                  </div>
                  {dailyAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between gap-2.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 tabular-nums sm:inline-flex sm:justify-start sm:rounded-[11px] sm:px-2.5 sm:py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: acc.color ?? "#0a84ff" }}
                        />
                        <span
                          title={acc.name}
                          className="font-medium leading-snug text-[var(--text-primary)]"
                        >
                          {acc.name}
                        </span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-bold text-[var(--text-primary)] sm:font-semibold">
                        {formatEur(acc.balance)}
                      </span>
                    </div>
                  ))}
                  {cashAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between gap-2.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 tabular-nums sm:inline-flex sm:justify-start sm:rounded-[11px] sm:px-2.5 sm:py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: acc.color ?? "#0f766e" }}
                        />
                        <span
                          title={acc.name}
                          className="font-medium leading-snug text-[var(--text-primary)]"
                        >
                          {acc.name}
                        </span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap font-bold text-[var(--text-primary)] sm:font-semibold">
                        {formatEur(acc.balance)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <button
                    type="button"
                    onClick={onOpenQuickExpense}
                    className="apple-btn-primary inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2.5 text-[12.5px] font-semibold sm:px-4 sm:py-2 sm:text-[13px]"
                  >
                    <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" />
                    <span className="sm:hidden">Dépense</span>
                    <span className="hidden sm:inline">Ajouter une dépense</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate("bills")}
                    className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2.5 text-[12.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] sm:px-3.5 sm:py-2 sm:text-[12px]"
                  >
                    Mes factures
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                  </button>
                </div>
              </div>

              {/* Anneau de répartition interactif (survol + clic synchronisés avec la légende) */}
              {(() => {
                const donutSegments: DonutSegment[] = [
                  {
                    label: "Fixes / mois",
                    shortLabel: "Fixes",
                    value: summary.monthlyFixedBills,
                    color: "#94a3b8",
                  },
                  {
                    label: "Lissage / mois",
                    shortLabel: "Lissage",
                    value: summary.monthlySmoothedProvisions,
                    color: "#14b8a6",
                  },
                  {
                    label: "SPF / Crédits",
                    shortLabel: "SPF",
                    value: summary.monthlyCommitments,
                    color: "#eab308",
                  },
                  {
                    label: "Épargne cible",
                    shortLabel: "Épargne",
                    value: summary.recommendedFreeSavings,
                    color: "#34d399",
                  },
                  {
                    label: "Budget mois cible",
                    shortLabel: "Budget",
                    value: summary.recommendedTransferToDaily,
                    color: "#60a5fa",
                  },
                ];
                return (
                  <div className="hidden sm:flex sm:flex-col sm:items-center sm:gap-1">
                    <BudgetDonutRing
                      centerLabel="Engagé"
                      centerValue={`${committedPct}%`}
                      segments={donutSegments}
                      activeIndex={activeDonutIdx}
                      onHoverIndex={setHoveredDonutIdx}
                      onToggleIndex={(idx) =>
                        setPinnedDonutIdx((prev) => (prev === idx ? null : idx))
                      }
                    />
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {pinnedDonutIdx !== null ? "Touche pour réinitialiser" : "Plan mensuel type"}
                    </span>
                  </div>
                );
              })()}
            </div>

            {/* Légende interactive du plan mensuel type (survol + clic synchronisés avec le donut) */}
            <div className="mt-5 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-4 text-[12px] sm:grid-cols-5">
              {[
                { label: "Fixes / mois", value: summary.monthlyFixedBills, color: "#94a3b8" },
                { label: "Lissage / mois", value: summary.monthlySmoothedProvisions, color: "#14b8a6" },
                { label: "SPF / Crédits", value: summary.monthlyCommitments, color: "#eab308" },
                { label: "Épargne cible", value: summary.recommendedFreeSavings, color: "#34d399" },
                { label: "Budget mois cible", value: summary.recommendedTransferToDaily, color: "#60a5fa" },
              ].map((pill, idx) => {
                const isActive = activeDonutIdx === idx;
                const isLastOddMobile = idx === 4;
                return (
                  <button
                    key={pill.label}
                    type="button"
                    onMouseEnter={() => setHoveredDonutIdx(idx)}
                    onMouseLeave={() => setHoveredDonutIdx(null)}
                    onClick={() => setPinnedDonutIdx((prev) => (prev === idx ? null : idx))}
                    style={{
                      borderColor: isActive ? pill.color : undefined,
                      boxShadow: isActive ? `0 0 0 1px ${pill.color}55` : undefined,
                    }}
                    className={`rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 text-left transition duration-150 sm:px-2.5 ${
                      isLastOddMobile
                        ? "col-span-2 flex items-center justify-between gap-2 sm:col-span-1 sm:block"
                        : ""
                    } ${
                      isActive
                        ? "scale-[1.02] bg-[var(--bg-control-strong)]"
                        : activeDonutIdx !== null
                          ? "opacity-65 hover:opacity-100"
                          : "hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: pill.color }}
                      />
                      <span className="truncate">{pill.label}</span>
                    </div>
                    <p
                      className={`font-semibold tabular-nums text-[var(--text-primary)] ${
                        isLastOddMobile ? "mt-0 sm:mt-0.5" : "mt-0.5"
                      }`}
                    >
                      {formatEur(pill.value)}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Alertes proactives d'échéances & rapatriements */}
          {upcomingAlerts.length > 0 && (
            <section className="apple-card border-[var(--gold)]/30 p-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-[var(--gold-soft)] text-[var(--gold)]">
                  <BellRing className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-[14px] font-semibold">Alertes & prochaines échéances</h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Anticipe tes rapatriements depuis l&apos;épargne avant le prélèvement
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {upcomingAlerts.map((alert) => {
                  const repatriateKey = `repat-${alert.id}`;
                  const doneMeta = activeTransferMetaByKey[repatriateKey];
                  const daysBadge =
                    alert.daysUntil <= 0
                      ? "Imminent"
                      : alert.daysUntil === 1
                        ? "Demain"
                        : `Dans ${alert.daysUntil} j`;
                  return (
                    <div
                      key={alert.id}
                      className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-semibold">{alert.title}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                alert.urgency === "soon"
                                  ? "bg-[var(--gold-soft)] text-[var(--gold)]"
                                  : "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                              }`}
                            >
                              {daysBadge} · {formatShortDate(alert.dueDate)}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                            {alert.message}
                          </p>
                        </div>
                        <span className="shrink-0 text-[15px] font-bold tabular-nums text-[var(--text-primary)]">
                          {formatEur(alert.amount)}
                        </span>
                      </div>

                      {alert.kind === "smoothed_due" &&
                        (doneMeta ? (
                          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-[11px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-3 py-2 text-[12px] font-semibold text-[var(--green)]">
                            <span className="flex items-center gap-1.5">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Rapatrié vers{" "}
                              {mainAccount?.name ?? "Principal"}
                            </span>
                            {canUndoTransfer(repatriateKey) && (
                              <button
                                type="button"
                                disabled={busyTransfer === repatriateKey}
                                onClick={() => undoTransferByKey(repatriateKey)}
                                className="flex items-center gap-1 rounded-full bg-[var(--gold)] px-2.5 py-1 text-[11px] font-bold text-black transition active:scale-95"
                              >
                                <RotateCcw className="h-3 w-3" /> Annuler
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busyTransfer === repatriateKey}
                            onClick={async () => {
                              setBusyTransfer(repatriateKey);
                              try {
                                const meta = await onExecuteTransfer({
                                  title: `Rapatriement provision · ${alert.title}`,
                                  amount: alert.amount,
                                  fromAccountId: savingsAccount?.id ?? null,
                                  toAccountId: mainAccount?.id ?? null,
                                  isProvision: false,
                                  fundAllProvisions: false,
                                  repatriateProvisionId: alert.id.startsWith("due-")
                                    ? alert.id.slice(4)
                                    : null,
                                  notes: `Préparation échéance du ${formatShortDate(alert.dueDate)}`,
                                });
                                if (meta) {
                                  onTransferMetaChange((prev) => ({
                                    ...prev,
                                    [repatriateKey]: meta,
                                  }));
                                }
                              } finally {
                                setBusyTransfer(null);
                              }
                            }}
                            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-[11px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition active:scale-[0.98] disabled:opacity-60"
                          >
                            {busyTransfer === repatriateKey ? (
                              "Transfert..."
                            ) : (
                              <>
                                <ArrowDownLeft className="h-3.5 w-3.5" /> Rapatrier{" "}
                                {formatEur(alert.amount)} ({savingsAccount?.name ?? "Épargne"} →{" "}
                                {mainAccount?.name ?? "Principal"})
                              </>
                            )}
                          </button>
                        ))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Tuiles KPI raffinées (masque Solde SPF si le module Engagements SPF est désactivé) */}
          {(() => {
            const showCommitmentsKpi =
              data.user?.enabled_modules ? Boolean(data.user.enabled_modules.commitments) : true;
            return (
          <div className={`grid gap-3 ${showCommitmentsKpi ? "grid-cols-3" : "grid-cols-2"}`}>
            <button
              type="button"
              onClick={() => onNavigate("bills")}
              className="apple-card p-3.5 text-left hover:border-[var(--border-strong)] active:scale-[0.98]"
            >
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">Rentrées / mois</p>
              <p className="display-figure mt-1.5 text-[18px] font-bold text-[var(--green)]">
                {formatEur(summary.monthlyIncome)}
              </p>
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={() => onNavigate("accounts")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onNavigate("accounts");
                }
              }}
              className="apple-card cursor-pointer p-3.5 text-left hover:border-[var(--border-strong)] active:scale-[0.98]"
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                <span>Provisions lissées</span>
                <InfoTooltip
                  label="Provisions lissées"
                  text="Argent déjà mis de côté chaque mois pour absorber tes grosses factures annuelles (assurance, eau, impôts) sans coup dur."
                />
              </div>
              <p className="display-figure mt-1.5 text-[18px] font-bold text-[var(--brand-strong)]">
                {formatEur(summary.totalProvisionedReserve)}
              </p>
            </div>

            {showCommitmentsKpi && (() => {
              const activeComs = data.commitments.filter((c) => c.status === "active" && c.remaining_balance > 0);
              const primarySchedule = activeComs[0] ? buildCommitmentSchedule(activeComs[0]) : null;
              return (
                <button
                  type="button"
                  onClick={() => onNavigate("commitments")}
                  className="apple-card p-3.5 text-left hover:border-[var(--border-strong)] active:scale-[0.98]"
                >
                  <p className="text-[11px] font-medium text-[var(--text-secondary)]">Restant dû SPF</p>
                  <p className="display-figure mt-1.5 text-[18px] font-bold text-[var(--gold)]">
                    {formatEur(summary.totalCommitmentsRemaining)}
                  </p>
                  {primarySchedule?.lastRegularMonthLabel && (
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      Mensualités jusqu&apos;en {primarySchedule.lastRegularMonthLabel}
                    </p>
                  )}
                </button>
              );
            })()}
          </div>
            );
          })()}

          {/* Fil direct des dernières opérations (accès immédiat dès l'Accueil, inclut saisies hors-ligne) */}
          <section className="apple-card p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight">Dernières opérations</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Tes 5 dernières saisies (vie courante &amp; rentrées)
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onOpenMonthlyHistory ? onOpenMonthlyHistory() : onNavigate("accounts")
                }
                className="tap-area shrink-0 text-[12.5px] font-semibold text-[var(--brand-strong)] hover:underline"
              >
                Tout voir →
              </button>
            </div>

            {recentExpenses.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-[var(--text-muted)]">
                Aucune opération récente pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {recentExpenses.map((tx) => {
                  const cat = getCategoryMeta(tx.category);
                  const acc = data.accounts.find((a) => a.id === tx.account_id);
                  const isOfflinePending = tx.id.startsWith("offline-");
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() =>
                        onOpenMonthlyHistory ? onOpenMonthlyHistory() : onNavigate("accounts")
                      }
                      className="flex w-full items-center gap-3 rounded-[14px] px-1 py-2.5 text-left transition hover:bg-[var(--bg-control)]"
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)]"
                        style={{ color: tx.kind === "transfer" ? "var(--blue)" : cat.color }}
                      >
                        {tx.kind === "transfer" ? (
                          <ArrowRightLeft className="h-4 w-4" />
                        ) : (
                          <CategoryIcon category={tx.category} className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                            {tx.title}
                          </p>
                          {isOfflinePending && (
                            <span className="shrink-0 rounded-full border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--gold)]">
                              En attente
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11.5px] text-[var(--text-secondary)]">
                          {acc?.name ?? "Compte"} · {formatShortDate(tx.occurred_on)} · {tx.category}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 whitespace-nowrap text-[14.5px] font-semibold tabular-nums ${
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
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Assistant de répartition multi-comptes */}
          <section id="section-plan-virements" className="apple-card scroll-mt-24 p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                <Sparkles className="h-4.5 w-4.5" />
              </span>
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight">Plan de virements du mois</h2>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Répartition prête depuis {mainAccount?.name ?? "ton compte principal"}
                </p>
              </div>
            </div>

            <div className="mb-3.5 rounded-[18px] border border-[var(--brand)]/25 bg-[var(--brand-soft)]/35 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      summary.proactiveNextMonthTight ? "bg-[var(--gold)]" : "bg-[var(--green)]"
                    }`}
                  />
                  <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    {summary.proactiveHeadline}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenSavingsSettings}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--brand)]/35 bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)] transition hover:border-[var(--brand)] active:scale-95"
                >
                  {data.settings.savings_target_mode === "smart"
                    ? "Épargne intelligente"
                    : data.settings.savings_target_mode === "percent"
                      ? `Objectif ${data.settings.savings_target_percent} %`
                      : `Objectif ${formatEur(data.settings.savings_target_amount)}`}
                  {" · Régler"}
                </button>
              </div>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                Après tes charges &amp; SPF, il reste{" "}
                <strong className="text-[var(--text-primary)]">
                  {formatEur(summary.availableAfterCommitted)}
                </strong>
                . Tu peux mettre{" "}
                <strong className="text-[var(--green)]">
                  {formatEur(summary.recommendedFreeSavings)}
                </strong>{" "}
                de côté en sécurité et garder{" "}
                <strong className="text-[var(--text-primary)]">
                  {formatEur(summary.recommendedTransferToDaily)}
                </strong>{" "}
                pour vivre.
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {summary.proactiveDetail}
              </p>
              {goalsPlan.totalMonthlyNeeded > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11.5px]">
                  <span className="text-[var(--text-secondary)]">
                    Projets d&apos;épargne ({goalsPlan.datedProjectsCount}) :{" "}
                    <strong
                      className={`tabular-nums ${
                        goalsPlan.totalMonthlyNeeded <= summary.recommendedFreeSavings
                          ? "text-[var(--green)]"
                          : "text-[var(--gold)]"
                      }`}
                    >
                      {formatEur(goalsPlan.totalMonthlyNeeded)} / mois
                    </strong>{" "}
                    {goalsPlan.totalMonthlyNeeded <= summary.recommendedFreeSavings
                      ? "· couverts par l'épargne libre"
                      : "· dépasse l'épargne libre du mois"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate("accounts")}
                    className="font-semibold text-[var(--brand-strong)] hover:underline"
                  >
                    Ajuster →
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {/* Flux 1 : Principal -> Épargne */}
              <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold leading-snug">
                      <PiggyBank className="h-4 w-4 shrink-0 text-[var(--green)]" />
                      <span>
                        {mainAccount?.name ?? "Principal"} → {savingsAccount?.name ?? "Épargne"}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)] tabular-nums">
                      {savingsBreakdown.projectsBudget > 0 ? (
                        <>
                          Provisions ({formatEur(summary.monthlySmoothedProvisions)}) · Projets (
                          {formatEur(savingsBreakdown.projectsBudget)}) · Libre (
                          {formatEur(savingsBreakdown.remainingFree)})
                        </>
                      ) : (
                        <>
                          Provisions ({formatEur(summary.monthlySmoothedProvisions)}) + Épargne libre (
                          {formatEur(summary.recommendedFreeSavings)})
                        </>
                      )}
                    </p>
                    {savingsBreakdown.items.length > 0 && (
                      <div className="mt-1 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setShowSavingsBreakdown((v) => !v)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-strong)] transition hover:underline"
                        >
                          {showSavingsBreakdown ? "Masquer le détail" : "Voir le détail par projet"}
                          <ChevronRight
                            className={`h-3 w-3 transition-transform ${
                              showSavingsBreakdown ? "rotate-90" : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSavingsAmount((v) => !v)}
                          className="tap-area text-[11px] font-semibold text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
                        >
                          {editingSavingsAmount ? "Fermer l'ajustement" : "Ajuster le montant"}
                        </button>
                      </div>
                    )}
                    {savingsBreakdown.items.length === 0 && (
                      <button
                        type="button"
                        onClick={() => setEditingSavingsAmount((v) => !v)}
                        className="tap-area mt-1 text-[11px] font-semibold text-[var(--brand-strong)] hover:underline"
                      >
                        {editingSavingsAmount ? "Fermer l'ajustement" : "Ajuster le montant ce mois-ci"}
                      </button>
                    )}
                  </div>
                  <p className="display-figure shrink-0 text-[20px] font-bold text-[var(--green)]">
                    {formatEur(effectiveSavingsAmount)}
                  </p>
                </div>

                {editingSavingsAmount && !activeTransferMetaByKey.savings && (
                  <div className="mt-3 space-y-2 rounded-[14px] border border-[var(--brand)]/25 bg-[var(--bg-card)]/80 p-3">
                    <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() =>
                          setCustomSavingsStr(summary.monthlySmoothedProvisions.toFixed(2))
                        }
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 py-1 text-[var(--text-primary)] transition hover:border-[var(--brand)]"
                      >
                        Provisions seules ({formatEur(summary.monthlySmoothedProvisions)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomSavingsStr("")}
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 py-1 text-[var(--text-primary)] transition hover:border-[var(--brand)]"
                      >
                        Plan complet ({formatEur(summary.recommendedTransferToSavings)})
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        value={customSavingsStr}
                        onChange={(e) => setCustomSavingsStr(e.target.value)}
                        placeholder={summary.recommendedTransferToSavings.toFixed(2)}
                        aria-label="Montant personnalisé vers l'épargne"
                        className="apple-input w-full px-3 py-1.5 text-[13.5px] font-bold tabular-nums"
                      />
                      <span className="text-[12px] font-semibold text-[var(--text-muted)]">€</span>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {effectiveSavingsAmount >= summary.monthlySmoothedProvisions - 0.01
                        ? `Incrémentera automatiquement toutes tes provisions lissées (${formatEur(summary.monthlySmoothedProvisions)}).`
                        : `Montant inférieur aux ${formatEur(summary.monthlySmoothedProvisions)} de lissage : les provisions ne seront pas incrémentées automatiquement.`}
                    </p>
                  </div>
                )}

                {showSavingsBreakdown && savingsBreakdown.items.length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-3 py-2.5 text-[11.5px] tabular-nums">
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>Provisions lissées (factures annuelles)</span>
                      <strong className="text-[var(--text-primary)]">
                        {formatEur(summary.monthlySmoothedProvisions)}
                      </strong>
                    </div>
                    {savingsBreakdown.items.map(({ goal, pace }) => (
                      <div
                        key={goal.id}
                        className="flex items-center justify-between text-[var(--text-secondary)]"
                      >
                        <span className="flex items-center gap-1.5 truncate pr-2">
                          <GoalIcon icon={goal.icon} className="h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
                          <span className="truncate">{goal.title}</span>
                        </span>
                        <strong className="shrink-0 text-[var(--brand-strong)]">
                          {formatEur(pace.monthlyNeeded ?? 0)}
                        </strong>
                      </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-1.5 text-[var(--text-secondary)]">
                      <span>Épargne libre restante (coussin)</span>
                      <strong className="text-[var(--green)]">
                        {formatEur(savingsBreakdown.remainingFree)}
                      </strong>
                    </div>
                  </div>
                )}

                {activeTransferMetaByKey.savings ? (
                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--green)]">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Virement enregistré & provisions alimentées
                    </span>
                    {canUndoTransfer("savings") && (
                      <button
                        type="button"
                        disabled={busyTransfer === "savings"}
                        onClick={() => undoTransferByKey("savings")}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--gold)] px-3 py-1 text-[11px] font-bold text-black transition active:scale-95"
                      >
                        <RotateCcw className="h-3 w-3" /> Annuler
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyTransfer === "savings" || effectiveSavingsAmount <= 0}
                    onClick={() => runTransfer("savings")}
                    className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-[14px] border border-[var(--green)]/25 bg-[var(--green-soft)] py-2.5 text-[13px] font-semibold text-[var(--green)] transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {busyTransfer === "savings" ? (
                      "Enregistrement..."
                    ) : (
                      <>
                        Valider {formatEur(effectiveSavingsAmount)} vers{" "}
                        {savingsAccount?.name ?? "l'épargne"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Flux 2 : Principal -> Revolut */}
              <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[14px] font-semibold leading-snug">
                      <CreditCard className="h-4 w-4 shrink-0 text-[var(--blue)]" />
                      <span>
                        {mainAccount?.name ?? "Principal"} → {dailyAccount?.name ?? "Compte quotidien"}
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                      Budget vie courante du mois complet (courses, carburant, sorties) — optionnel,
                      à virer en début de mois si tu paies le quotidien via{" "}
                      {dailyAccount?.name ?? "ton compte quotidien"}.
                    </p>
                  </div>
                  <p className="display-figure shrink-0 text-[20px] font-bold text-[var(--blue)]">
                    {formatEur(summary.recommendedTransferToDaily)}
                  </p>
                </div>

                {livePosition.mainFreeAfterBills < summary.recommendedTransferToDaily && (
                  <p className="mt-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)] tabular-nums">
                    Repère aujourd&apos;hui : il reste{" "}
                    <strong className="text-[var(--text-primary)]">
                      {formatEur(livePosition.mainFreeAfterBills)}
                    </strong>{" "}
                    libres sur {mainAccount?.name ?? "Principal"} (après tes factures encore à
                    passer), car le mois est déjà entamé.
                  </p>
                )}

                {activeTransferMetaByKey.daily ? (
                  <div className="mt-3.5 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--blue)]/30 bg-[var(--blue-soft)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--blue)]">
                    <span className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Transféré vers{" "}
                      {dailyAccount?.name ?? "Compte quotidien"}
                    </span>
                    {canUndoTransfer("daily") && (
                      <button
                        type="button"
                        disabled={busyTransfer === "daily"}
                        onClick={() => undoTransferByKey("daily")}
                        className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--gold)] px-3 py-1 text-[11px] font-bold text-black transition active:scale-95"
                      >
                        <RotateCcw className="h-3 w-3" /> Annuler
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busyTransfer === "daily" || summary.recommendedTransferToDaily <= 0}
                    onClick={() => runTransfer("daily")}
                    className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-[14px] border border-[var(--blue)]/25 bg-[var(--blue-soft)] py-2.5 text-[13px] font-semibold text-[var(--blue)] transition active:scale-[0.98] disabled:opacity-50"
                  >
                    {busyTransfer === "daily" ? (
                      "Enregistrement..."
                    ) : (
                      <>
                        Valider le transfert vie courante
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </section>
        </>
      ) : (
        /* VUE ANNUELLE — Graphique interactif 12 mois + liste cliquable */
        <div className="space-y-4">
          <section className="apple-hero p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[var(--brand-strong)]">
                <CalendarRange className="h-4 w-4" />
                <span className="text-[12px] font-semibold uppercase tracking-wider">
                  Projection sur 12 mois
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                <TrendingUp className="h-3 w-3 text-[var(--brand-strong)]" /> Reste à vivre mensuel
              </span>
            </div>

            {/* Graphique à barres proportionnel avec légende claire */}
            <div className="mt-5 grid grid-cols-12 items-end gap-1.5 pt-2">
              {annualProjection.map((m) => {
                const heightPct =
                  m.remainingForDaily > 0
                    ? Math.max(4, Math.round((m.remainingForDaily / maxAnnualLiving) * 100))
                    : 2;
                const hasAlert = m.balloonReviewAlerts.length > 0;
                const hasAnnualBill = m.annualBillsDueCount > 0;
                return (
                  <button
                    key={m.yearMonth}
                    type="button"
                    onClick={() => setSelectedAnnualMonth(m)}
                    title={`${m.fullMonthLabel} : ${formatEur(m.remainingForDaily)}`}
                    className="group flex flex-col items-center gap-1.5"
                  >
                    <div className="flex h-24 w-full items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full max-w-[18px] rounded-full transition-all duration-300 group-hover:scale-110 ${
                          hasAlert
                            ? "bg-gradient-to-t from-amber-500/80 to-yellow-300"
                            : hasAnnualBill
                              ? "bg-gradient-to-t from-teal-600 to-teal-300"
                              : "bg-gradient-to-t from-blue-600/80 to-sky-400"
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                      {m.monthLabel.split(" ")[0]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-sky-400" /> Mois standard
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-teal-400" /> Facture annuelle prévue
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400" /> Révision / renégociation SPF
                </span>
              </div>
              <span className="tabular-nums">Pic : {formatEur(maxAnnualLiving)}</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-4">
              <div className="rounded-[16px] bg-[var(--bg-control)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Rentrées / an</p>
                <p className="display-figure mt-1 text-[16px] font-bold text-[var(--green)]">
                  {formatEur(summary.monthlyIncome * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-control)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Fixes / an</p>
                <p className="display-figure mt-1 text-[16px] font-bold">
                  {formatEur(summary.monthlyFixedBills * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-control)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Lissage / an</p>
                <p className="display-figure mt-1 text-[16px] font-bold text-[var(--brand-strong)]">
                  {formatEur(summary.monthlySmoothedProvisions * 12)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--bg-control)] p-3">
                <p className="text-[11px] text-[var(--text-secondary)]">Épargne libre / an</p>
                <p className="display-figure mt-1 text-[16px] font-bold text-[var(--blue)]">
                  {formatEur(annualTotalFreeSavings)}
                </p>
              </div>
            </div>
          </section>

          <section className="apple-card divide-y divide-[var(--border-subtle)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                Projection mois par mois
              </p>
              <p className="text-[11.5px] text-[var(--text-muted)]">
                Touche un mois pour ouvrir sa cascade détaillée
              </p>
            </div>
            {annualProjection.map((m) => {
              const [monthShort, yearShort] = m.monthLabel.split(" ");
              return (
                <button
                  key={m.yearMonth}
                  type="button"
                  onClick={() => setSelectedAnnualMonth(m)}
                  className="group block w-full px-4 py-3.5 text-left transition hover:bg-[var(--bg-card-hover)] active:bg-[var(--bg-card-hover)]"
                >
                  <div className="flex items-center justify-between gap-3">
                    {/* Gauche : Pastille mois + Ventilation chiffrée */}
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-11 w-13 shrink-0 flex-col items-center justify-center rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] leading-tight">
                        <span className="text-[12.5px] font-bold text-[var(--text-primary)]">
                          {monthShort}
                        </span>
                        {yearShort && (
                          <span className="text-[10px] font-medium text-[var(--text-muted)]">
                            20{yearShort}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-[12.5px] tabular-nums">
                          <span className="text-[var(--text-secondary)]">
                            Engagé{" "}
                            <strong className="font-semibold text-[var(--text-primary)]">
                              {formatEur(m.totalCommitted)}
                            </strong>
                          </span>
                          <span className="text-[var(--text-muted)]" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-[var(--text-secondary)]">
                            Épargne{" "}
                            <strong className="font-semibold text-[var(--green)]">
                              {formatEur(m.freeSavings)}
                            </strong>
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                          <span className="rounded-md bg-[var(--bg-control)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                            Fixes {formatEur(m.fixedBills)}
                          </span>
                          <span className="rounded-md bg-[var(--bg-control)] px-1.5 py-0.5 text-[var(--brand-strong)]">
                            Lissage {formatEur(m.smoothedTransfer)}
                          </span>
                          {m.commitmentsDue > 0 && (
                            <span className="rounded-md bg-[var(--gold-soft)] px-1.5 py-0.5 font-medium text-[var(--gold)]">
                              SPF {formatEur(m.commitmentsDue)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Droite : Rapatriement compact (desktop) + Reste à vivre mis en avant + Chevron */}
                    <div className="flex shrink-0 items-center gap-3">
                      {m.annualBillsDueCount > 0 && (
                        <span className="hidden max-w-[260px] items-center gap-1.5 rounded-full border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--brand-strong)] md:inline-flex">
                          <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">
                            <strong className="tabular-nums">
                              {formatEur(m.annualBillsDueAmount)}
                            </strong>{" "}
                            · {m.annualBillsNames.join(" + ")}
                          </span>
                        </span>
                      )}

                      <div className="text-right">
                        <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Reste à vivre
                        </p>
                        <p className="display-figure text-[16px] font-bold tabular-nums text-sky-400 sm:text-[17px]">
                          {formatEur(m.remainingForDaily)}
                        </p>
                      </div>

                      <ChevronRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-0.5 group-hover:text-[var(--text-primary)]" />
                    </div>
                  </div>

                  {/* Badges compacts sous la ligne (rapatriement sur mobile + alertes révision SPF) */}
                  {(m.annualBillsDueCount > 0 || m.balloonReviewAlerts.length > 0) && (
                    <div className="mt-2.5 flex flex-wrap gap-2 pl-0 sm:pl-16">
                      {m.annualBillsDueCount > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-2.5 py-1 text-[11.5px] text-[var(--brand-strong)] md:hidden">
                          <ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Rapatrier {formatEur(m.annualBillsDueAmount)}</strong> ·{" "}
                            {m.annualBillsNames.join(" + ")}
                          </span>
                        </span>
                      )}

                      {m.balloonReviewAlerts.length > 0 && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--gold)]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{m.balloonReviewAlerts.join(" · ")}</span>
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </section>

          {/* BottomSheet Détail complet d'un mois */}
          <BottomSheet
            open={Boolean(selectedAnnualMonth)}
            onClose={() => setSelectedAnnualMonth(null)}
            title={selectedAnnualMonth ? `Détail — ${selectedAnnualMonth.fullMonthLabel}` : ""}
            subtitle="Cascade complète, virements et rapatriements prévus"
          >
            {selectedAnnualMonth && (
              <div className="space-y-4">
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
                        Budget vie courante du mois
                      </span>
                      <span className="display-figure text-[22px] font-bold text-[var(--blue)]">
                        {formatEur(selectedAnnualMonth.remainingForDaily)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Virements réellement enregistrés sur tes relevés pour ce mois */}
                {(() => {
                  const realMonthTransfers = data.transactions.filter(
                    (t) =>
                      t.kind === "transfer" &&
                      t.occurred_on.startsWith(selectedAnnualMonth.yearMonth)
                  );
                  return (
                    <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                      <p className="mb-2.5 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        Virements réellement effectués ce mois-ci
                      </p>
                      {realMonthTransfers.length === 0 ? (
                        <p className="rounded-[12px] bg-[var(--bg-control)] px-3 py-2.5 text-[12.5px] text-[var(--text-secondary)]">
                          Aucun virement interne enregistré sur tes extraits pour ce mois.
                        </p>
                      ) : (
                        <div className="space-y-2 text-[13px] tabular-nums">
                          {realMonthTransfers.map((tr) => {
                            const fromA = data.accounts.find((a) => a.id === tr.account_id);
                            const toA = data.accounts.find((a) => a.id === tr.to_account_id);
                            return (
                              <div
                                key={tr.id}
                                className="flex items-center justify-between gap-2 rounded-[12px] bg-[var(--bg-control)] px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-medium">
                                    {fromA?.name ?? "Source"} → {toA?.name ?? "Destination"}
                                  </p>
                                  <p className="text-[11px] text-[var(--text-muted)]">
                                    {formatShortDate(tr.occurred_on)} · {tr.title}
                                  </p>
                                </div>
                                <strong className="shrink-0 text-[var(--green)]">
                                  {formatEur(tr.amount)}
                                </strong>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Plan indicatif (projection théorique — non exécuté tant que tu ne le valides pas) */}
                <div className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                  <p className="mb-1 text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                    Plan de répartition conseillé (indicatif)
                  </p>
                  <p className="mb-2.5 text-[11px] text-[var(--text-muted)]">
                    Montants théoriques du budget mensuel — aucun virement n&apos;est considéré
                    comme fait tant qu&apos;il n&apos;apparaît pas sur tes relevés.
                  </p>
                  <div className="space-y-2 text-[13px] tabular-nums">
                    <div className="flex items-center justify-between rounded-[12px] bg-[var(--bg-control)] px-3 py-2.5">
                      <span>
                        {mainAccount?.name ?? "Principal"} → {savingsAccount?.name ?? "Épargne"}{" "}
                        <span className="text-[11px] text-[var(--text-muted)]">(conseillé)</span>
                      </span>
                      <strong className="text-[var(--green)]">
                        {formatEur(selectedAnnualMonth.transferToSavings)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between rounded-[12px] bg-[var(--bg-control)] px-3 py-2.5">
                      <span>
                        Budget vie courante{" "}
                        <span className="text-[11px] text-[var(--text-muted)]">
                          (à garder sur {mainAccount?.name ?? "Principal"} ou virer vers{" "}
                          {dailyAccount?.name ?? "ton compte quotidien"})
                        </span>
                      </span>
                      <strong className="text-[var(--blue)]">
                        {formatEur(selectedAnnualMonth.remainingForDaily)}
                      </strong>
                    </div>
                  </div>
                </div>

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
                      Ton effort lissé reste toujours à{" "}
                      <strong className="text-[var(--text-primary)]">
                        {formatEur(selectedAnnualMonth.smoothedTransfer)}/mois
                      </strong>
                      . Rapatrie simplement ce montant depuis ta poche provisions vers{" "}
                      {mainAccount?.name ?? "ton compte principal"} pour régler :
                    </p>
                    <div className="mt-2.5 space-y-1.5">
                      {selectedAnnualMonth.annualBillsDetails.map((b, i) => (
                        <div
                          key={i}
                          className="flex items-center justify-between rounded-[10px] bg-[var(--bg-card)]/80 px-3 py-2 text-[13px]"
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
