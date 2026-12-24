"use client";

import { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
  CalendarDays,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { CategoryIcon } from "./CategoryIcon";
import {
  classifyTransactionOrigin,
  computeMonthlySummary,
  formatEur,
  formatShortDate,
  getLocalYearMonth,
  round2,
  type TransactionOrigin,
} from "@/lib/budget";
import { getCategoryMeta } from "@/lib/smart-categories";
import { dailySpendingAmount, dailySpendingCategory } from "@/lib/daily-spending";
import type { BootstrapPayload, Transaction } from "@/lib/types";

interface MonthlyExpensesHistoryViewProps {
  data: BootstrapPayload;
  onOpenQuickExpense: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => Promise<void>;
}

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLong(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  const label = new Intl.DateTimeFormat("fr-BE", {
    month: "long",
    year: "numeric",
  }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatMonthShort(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("fr-BE", { month: "short" })
    .format(new Date(y, m - 1, 1))
    .replace(".", "");
}

function csvSafeCell(val: string | number | null | undefined): string {
  const raw = String(val ?? "");
  const escaped = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${escaped.replace(/"/g, '""')}"`;
}

const ORIGIN_BADGES: Record<TransactionOrigin, { label: string; color: string }> = {
  daily_expense: { label: "Vie courante", color: "var(--brand-strong)" },
  fixed_bill: { label: "Facture", color: "var(--text-secondary)" },
  commitment: { label: "SPF / Crédit", color: "var(--gold)" },
  cash_withdrawal: { label: "Retrait d'espèces", color: "var(--blue)" },
  refund: { label: "Remboursement", color: "var(--green)" },
  income: { label: "Rentrée", color: "var(--green)" },
  transfer: { label: "Virement", color: "var(--blue)" },
};

const isDailyOrigin = (origin: TransactionOrigin) =>
  origin === "daily_expense" || origin === "refund";

export function MonthlyExpensesHistoryView({
  data,
  onOpenQuickExpense,
  onEditTransaction,
  onDeleteTransaction,
}: MonthlyExpensesHistoryViewProps) {
  const currentYm = useMemo(() => getLocalYearMonth(), []);
  const [selectedYm, setSelectedYm] = useState<string>(currentYm);
  const [showAllMonths, setShowAllMonths] = useState(false);
  // Par défaut : UNIQUEMENT les dépenses de vie courante (sans factures fixes, ni SPF, ni rentrées, ni virements)
  const [scope, setScope] = useState<"daily_only" | "bank_journal">("daily_only");
  const [selectedAccountId, setSelectedAccountId] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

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

  // Classement propre de toutes les transactions (une seule passe mémoïsée)
  const classifiedTx = useMemo(
    () =>
      data.transactions.map((tx) => ({
        tx,
        origin: classifyTransactionOrigin(tx, data),
        spent: dailySpendingAmount(tx, data),
        category: dailySpendingCategory(tx, data),
      })),
    [data]
  );

  // Achats de vie courante, moins les remboursements reçus (pour l'histogramme & les bilans)
  const dailySpending = useMemo(
    () => classifiedTx.filter((item) => isDailyOrigin(item.origin)),
    [classifiedTx]
  );

  // Mois qui contiennent réellement des opérations (pour sauter directement à Juin 2026, Avril 2025, etc.)
  const availableDataMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of data.transactions) {
      if (tx.occurred_on && tx.occurred_on.length >= 7) {
        set.add(tx.occurred_on.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.transactions]);

  // Fenêtre des 6 derniers mois centrée sur le mois sélectionné (ou mois courant)
  const sixMonthSeries = useMemo(() => {
    const anchor = selectedYm;
    const months: {
      ym: string;
      shortLabel: string;
      expenses: number;
      count: number;
    }[] = [];

    for (let offset = -5; offset <= 0; offset++) {
      const ym = shiftYearMonth(anchor, offset);
      let expenses = 0;
      let count = 0;
      for (const { tx, spent } of dailySpending) {
        if (!tx.occurred_on.startsWith(ym)) continue;
        expenses = round2(expenses + spent);
        count += 1;
      }
      months.push({
        ym,
        shortLabel: formatMonthShort(ym),
        expenses,
        count,
      });
    }
    return months;
  }, [dailySpending, selectedYm]);

  // Échelle proportionnelle aux dépenses réelles des 6 mois affichés (évite d'écraser un mois en cours)
  const maxBarExpense = useMemo(
    () => Math.max(10, ...sixMonthSeries.map((m) => m.expenses)),
    [sixMonthSeries]
  );

  // Bilan des dépenses de vie courante du mois face au Reste à vivre
  // Pour le mois en cours, compare à période égale (du 1er au même jour du mois précédent)
  const monthStats = useMemo(() => {
    const prevYm = shiftYearMonth(selectedYm, -1);
    const isCurrentPartialMonth = !showAllMonths && selectedYm === currentYm;
    const todayDay = new Date().getDate();
    let spent = 0;
    let count = 0;
    let prevSpent = 0;

    for (const { tx, spent: amount, origin } of dailySpending) {
      if (showAllMonths || tx.occurred_on.startsWith(selectedYm)) {
        spent = round2(spent + amount);
        if (origin === "daily_expense") count += 1;
      }
      if (!showAllMonths && tx.occurred_on.startsWith(prevYm)) {
        if (isCurrentPartialMonth) {
          const txDay = Number(tx.occurred_on.slice(8, 10)) || 31;
          if (txDay <= todayDay) {
            prevSpent = round2(prevSpent + amount);
          }
        } else {
          prevSpent = round2(prevSpent + amount);
        }
      }
    }

    const livingBudget = summary.recommendedTransferToDaily;
    const remainingBudget = round2(livingBudget - spent);
    const usedPct = livingBudget > 0 ? Math.round((spent / livingBudget) * 100) : 0;
    const deltaPct =
      prevSpent > 0 ? Math.round(((spent - prevSpent) / prevSpent) * 100) : null;

    return {
      spent,
      count,
      livingBudget,
      remainingBudget,
      usedPct,
      prevSpent,
      deltaPct,
      prevShortLabel: formatMonthShort(prevYm),
      isCurrentPartialMonth,
      todayDay,
    };
  }, [dailySpending, selectedYm, currentYm, showAllMonths, summary.recommendedTransferToDaily]);

  // Répartition par catégorie des dépenses courantes de la période
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const { tx, spent, category } of dailySpending) {
      if (!showAllMonths && !tx.occurred_on.startsWith(selectedYm)) continue;
      if (selectedAccountId !== "all" && tx.account_id !== selectedAccountId) continue;
      map.set(category, round2((map.get(category) ?? 0) + spent));
      total = round2(total + spent);
    }
    return {
      total,
      entries: Array.from(map.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [dailySpending, selectedYm, showAllMonths, selectedAccountId]);

  // Liste filtrée selon le périmètre choisi (Vie courante par défaut, ou Journal bancaire complet)
  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return classifiedTx.filter(({ tx, origin, category }) => {
      if (scope === "daily_only" && !isDailyOrigin(origin)) return false;
      if (!showAllMonths && !tx.occurred_on.startsWith(selectedYm)) return false;
      if (selectedAccountId !== "all") {
        if (tx.account_id !== selectedAccountId && tx.to_account_id !== selectedAccountId) {
          return false;
        }
      }
      if (selectedCategory && category !== selectedCategory) return false;
      if (q) {
        const hay = `${tx.title} ${tx.category} ${tx.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    classifiedTx,
    scope,
    selectedYm,
    showAllMonths,
    selectedAccountId,
    selectedCategory,
    searchQuery,
  ]);

  const hiddenNonDailyCount = useMemo(() => {
    if (scope !== "daily_only") return 0;
    return classifiedTx.filter(({ tx, origin }) => {
      if (isDailyOrigin(origin)) return false;
      if (!showAllMonths && !tx.occurred_on.startsWith(selectedYm)) return false;
      return true;
    }).length;
  }, [classifiedTx, scope, selectedYm, showAllMonths]);

  // Groupement par date
  const groupedByDate = useMemo(() => {
    const map = new Map<string, { tx: Transaction; origin: TransactionOrigin }[]>();
    for (const item of filteredItems) {
      const key = item.tx.occurred_on || "Sans date";
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [filteredItems]);

  const handleExportMonthCsv = () => {
    const headers = ["Date", "Libellé", "Nature", "Montant (€)", "Compte", "Catégorie", "Notes"];
    const rows = filteredItems.map(({ tx, origin }) => {
      const acc = data.accounts.find((a) => a.id === tx.account_id)?.name ?? "";
      const signedAmt = tx.kind === "expense" ? -tx.amount : tx.amount;
      return [
        csvSafeCell(tx.occurred_on),
        csvSafeCell(tx.title),
        csvSafeCell(ORIGIN_BADGES[origin].label),
        csvSafeCell(signedAmt.toFixed(2).replace(".", ",")),
        csvSafeCell(acc),
        csvSafeCell(tx.category),
        csvSafeCell(tx.notes),
      ].join(";");
    });
    const csv = `\uFEFF${headers.join(";")}\n${rows.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = showAllMonths
      ? "Ankora_Depenses_Historique.csv"
      : `Ankora_Depenses_${selectedYm}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 1. Navigateur de mois + Histogramme 6 mois (UNIQUEMENT dépenses de vie courante) */}
      <section className="apple-hero p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setShowAllMonths(false);
                setSelectedYm((prev) => shiftYearMonth(prev, -1));
              }}
              aria-label="Mois précédent"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-[148px] text-center">
              <p className="text-[16px] font-bold tracking-tight">
                {showAllMonths ? "Toutes les dépenses" : formatMonthLong(selectedYm)}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Vie courante uniquement (hors factures & SPF)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowAllMonths(false);
                setSelectedYm((prev) => shiftYearMonth(prev, 1));
              }}
              aria-label="Mois suivant"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {!showAllMonths && selectedYm !== currentYm && (
              <button
                type="button"
                onClick={() => setSelectedYm(currentYm)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Ce mois
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowAllMonths((v) => !v)}
              className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition ${
                showAllMonths
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
              }`}
            >
              {showAllMonths ? "Par mois" : "Tous les mois"}
            </button>
          </div>
        </div>

        {/* 3 Tuiles Bilan Dépenses courantes vs Reste à vivre */}
        <div className="mt-4 grid grid-cols-3 gap-2 tabular-nums sm:gap-2.5">
          <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-2.5 sm:p-3">
            <p className="truncate text-[11px] text-[var(--text-secondary)]">Dépensé</p>
            <p className="display-figure mt-1 truncate text-[15px] font-bold text-[var(--text-primary)] sm:text-[18px]">
              {formatEur(monthStats.spent)}
            </p>
            {!showAllMonths && monthStats.deltaPct !== null ? (
              <p
                className={`mt-0.5 inline-flex items-center gap-0.5 text-[10.5px] font-medium ${
                  monthStats.deltaPct <= 0 ? "text-[var(--green)]" : "text-[var(--red)]"
                }`}
              >
                {monthStats.deltaPct <= 0 ? (
                  <TrendingDown className="h-3 w-3" />
                ) : (
                  <TrendingUp className="h-3 w-3" />
                )}
                {monthStats.deltaPct > 0 ? `+${monthStats.deltaPct}%` : `${monthStats.deltaPct}%`} vs{" "}
                {monthStats.prevShortLabel}
                {monthStats.isCurrentPartialMonth ? ` (au j.${monthStats.todayDay})` : ""}
              </p>
            ) : (
              <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                {monthStats.count} achat{monthStats.count > 1 ? "s" : ""}
              </p>
            )}
          </div>

          <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-2.5 sm:p-3">
            <p className="truncate text-[11px] text-[var(--text-secondary)]">Budget / mois</p>
            <p className="display-figure mt-1 truncate text-[15px] font-bold text-[var(--blue)] sm:text-[18px]">
              {formatEur(monthStats.livingBudget)}
            </p>
            <p className="mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">Reste à vivre</p>
          </div>

          <div className="min-w-0 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-2.5 sm:p-3">
            <p className="truncate text-[11px] text-[var(--text-secondary)]">
              {showAllMonths
                ? "Moy. / mois"
                : monthStats.remainingBudget >= 0
                  ? "Marge budget"
                  : "Dépassement"}
            </p>
            <p
              className="display-figure mt-1 truncate text-[15px] font-bold sm:text-[18px]"
              style={{
                color: showAllMonths
                  ? "var(--green)"
                  : monthStats.remainingBudget >= 0
                    ? "var(--green)"
                    : "var(--red)",
              }}
            >
              {showAllMonths
                ? formatEur(round2(monthStats.spent / Math.max(1, sixMonthSeries.filter((m) => m.count > 0).length)))
                : formatEur(monthStats.remainingBudget)}
            </p>
            {!showAllMonths && (
              <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                {monthStats.usedPct} % consommé
              </p>
            )}
          </div>
        </div>

        {/* Jauge de consommation du Reste à vivre sur le mois sélectionné */}
        {!showAllMonths && monthStats.livingBudget > 0 && (
          <div className="mt-3 space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, monthStats.usedPct))}%`,
                  backgroundColor:
                    monthStats.usedPct > 100
                      ? "var(--red)"
                      : monthStats.usedPct >= 80
                        ? "var(--gold)"
                        : "var(--green)",
                  opacity: 0.9,
                }}
                className="h-full rounded-full transition-all duration-500"
              />
            </div>
          </div>
        )}

        {/* Histogramme cliquable sur 6 mois */}
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5 font-medium">
              <CalendarDays className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
              Dépenses de vie courante (6 mois jusqu&apos;au mois affiché)
            </span>
            <span>Touche un mois</span>
          </div>

          {availableDataMonths.length > 1 && (
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {availableDataMonths.map((ym) => {
                const active = !showAllMonths && selectedYm === ym;
                return (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => {
                      setShowAllMonths(false);
                      setSelectedYm(ym);
                    }}
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold capitalize transition ${
                      active
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {formatMonthShort(ym)} {ym.slice(0, 4)}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-6 items-end gap-2 pt-2">
            {sixMonthSeries.map((m) => {
              const isSelected = !showAllMonths && m.ym === selectedYm;
              const pct =
                m.expenses > 0 ? Math.max(4, Math.round((m.expenses / maxBarExpense) * 100)) : 2;
              return (
                <button
                  key={m.ym}
                  type="button"
                  onClick={() => {
                    setShowAllMonths(false);
                    setSelectedYm(m.ym);
                  }}
                  className="group flex flex-col items-center gap-1.5"
                >
                  <span className="whitespace-nowrap text-[10px] font-medium tabular-nums text-[var(--text-muted)] group-hover:text-[var(--text-primary)]">
                    {m.expenses > 0 ? `${Math.round(m.expenses)}\u00A0€` : "0\u00A0€"}
                  </span>
                  <div className="flex h-20 w-full items-end justify-center">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[28px] rounded-[8px] transition-all duration-300 ${
                        isSelected
                          ? "bg-[var(--brand)] shadow-md"
                          : m.expenses > 0
                            ? "bg-[var(--border-strong)] group-hover:bg-[var(--text-muted)]"
                            : "bg-[var(--bg-control-strong)]"
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold capitalize ${
                      isSelected ? "text-[var(--brand-strong)]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {m.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[var(--text-muted)]">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" /> Mois sélectionné
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" /> Mois précédents
              </span>
            </div>
            <span className="tabular-nums">Échelle max : {formatEur(maxBarExpense)}</span>
          </div>
        </div>
      </section>

      {/* 2. Répartition des dépenses courantes par catégorie */}
      {categoryBreakdown.entries.length > 0 && (() => {
        const hasMore = categoryBreakdown.entries.length > 6;
        const visibleEntries = showAllCategories
          ? categoryBreakdown.entries
          : categoryBreakdown.entries.slice(0, 6);
        const visibleTotal = round2(visibleEntries.reduce((s, [, amt]) => s + amt, 0));
        const visibleSharePct =
          categoryBreakdown.total > 0
            ? Math.min(100, Math.round((visibleTotal / categoryBreakdown.total) * 100))
            : 100;
        return (
        <section className="apple-card p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[14.5px] font-semibold">
                {hasMore && !showAllCategories ? "Top 6 postes de dépenses" : "Postes de dépenses"} ·{" "}
                {showAllMonths ? "Tout" : formatMonthLong(selectedYm)}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {hasMore && !showAllCategories
                  ? `Représente ${visibleSharePct} % du total (${categoryBreakdown.entries.length} postes au total) · touche un poste pour filtrer`
                  : "Touche un poste pour filtrer les achats ci-dessous"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {hasMore && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories((v) => !v)}
                  className="text-[11.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {showAllCategories ? "Top 6" : `Voir les ${categoryBreakdown.entries.length}`}
                </button>
              )}
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => setSelectedCategory(null)}
                  className="text-[11.5px] font-semibold text-[var(--brand-strong)]"
                >
                  Tout afficher
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            {visibleEntries.map(([catName, amount]) => {
              const meta = getCategoryMeta(catName);
              const pct =
                categoryBreakdown.total > 0
                  ? Math.max(2, Math.round((amount / categoryBreakdown.total) * 100))
                  : 0;
              const active = selectedCategory === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setSelectedCategory((prev) => (prev === catName ? null : catName))}
                  className={`block w-full rounded-[14px] border p-2.5 text-left transition ${
                    active
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)]/60 hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="flex items-center gap-2 font-medium">
                      <span style={{ color: meta.color }}>
                        <CategoryIcon category={catName} className="h-3.5 w-3.5" />
                      </span>
                      <span>{catName}</span>
                    </span>
                    <span className="font-semibold tabular-nums">
                      {formatEur(amount)}{" "}
                      <span className="text-[11px] font-normal text-[var(--text-muted)]">
                        ({pct} %)
                      </span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: meta.color, opacity: 0.85 }}
                      className="h-full rounded-full"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
        );
      })()}

      {/* 3. Journal des dépenses du mois */}
      <section className="apple-card p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15.5px] font-semibold tracking-tight">
              {scope === "daily_only" ? "Dépenses réalisées" : "Historique complet des opérations"}
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {filteredItems.length} ligne{filteredItems.length > 1 ? "s" : ""}
              {selectedCategory ? ` · ${selectedCategory}` : ""}
              {scope === "daily_only" && hiddenNonDailyCount > 0
                ? ` · ${hiddenNonDailyCount} écriture${hiddenNonDailyCount > 1 ? "s" : ""} (factures/SPF/virements/retraits) hors dépenses`
                : ""}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {filteredItems.length > 0 && (
              <button
                type="button"
                onClick={handleExportMonthCsv}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
              >
                <Download className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> CSV
              </button>
            )}
            <button
              type="button"
              onClick={onOpenQuickExpense}
              className="apple-btn-primary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px] font-semibold"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" /> Dépense
            </button>
          </div>
        </div>

        {/* Recherche */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher un magasin, une catégorie ou une note..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="apple-input w-full py-2.5 pl-10 pr-9 text-[13.5px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Effacer"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Périmètre clair : Dépenses courantes uniquement vs Journal bancaire complet */}
        <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          <button
            type="button"
            onClick={() => setScope("daily_only")}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold transition ${
              scope === "daily_only"
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
            }`}
          >
            Dépenses courantes
          </button>
          <button
            type="button"
            onClick={() => setScope("bank_journal")}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[11.5px] font-semibold transition ${
              scope === "bank_journal"
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
            }`}
          >
            Toutes les opérations
          </button>
        </div>

        {/* Filtre par compte */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedAccountId("all")}
            className={`shrink-0 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition ${
              selectedAccountId === "all"
                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
            }`}
          >
            Tous les comptes
          </button>
          {data.accounts.map((acc) => (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelectedAccountId(acc.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold transition ${
                selectedAccountId === acc.id
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: acc.color }} />
              {acc.name}
            </button>
          ))}
        </div>

        {groupedByDate.length === 0 ? (
          <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/40 px-4 py-8 text-center">
            <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              {scope === "daily_only" ? "Aucune dépense de vie courante" : "Aucune opération"} sur{" "}
              {showAllMonths ? "cette recherche" : formatMonthLong(selectedYm)}
            </p>
            <p className="mt-1 text-[12px] text-[var(--text-muted)]">
              Tes factures fixes restent dans l&apos;onglet Factures et tes mensualités SPF dans SPF &amp; Impôts.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedByDate.map(([dateKey, items]) => {
              const dayExpenseTotal = round2(
                items
                  .filter(({ tx }) => tx.kind === "expense")
                  .reduce((s, { tx }) => s + tx.amount, 0)
              );
              return (
                <div key={dateKey} className="space-y-1.5">
                  <div className="flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>{formatShortDate(dateKey)}</span>
                    {dayExpenseTotal > 0 && (
                      <span className="tabular-nums">−{formatEur(dayExpenseTotal)}</span>
                    )}
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5">
                    {items.map(({ tx, origin }) => {
                      const cat = getCategoryMeta(tx.category);
                      const fromAcc = data.accounts.find((a) => a.id === tx.account_id);
                      const toAcc = data.accounts.find((a) => a.id === tx.to_account_id);
                      const badge = ORIGIN_BADGES[origin];
                      return (
                        <div key={tx.id} className="flex items-start gap-3 py-3">
                          <span
                            className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px]"
                            style={{
                              backgroundColor:
                                tx.kind === "transfer" ? "var(--blue-soft)" : `${cat.color}22`,
                              color: tx.kind === "transfer" ? "var(--blue)" : cat.color,
                            }}
                          >
                            {tx.kind === "transfer" ? (
                              <ArrowRightLeft className="h-4.5 w-4.5" />
                            ) : (
                              <CategoryIcon category={tx.category} className="h-4.5 w-4.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            {/* Ligne 1 : Titre lisible + Montant aligné à droite */}
                            <div className="flex items-start justify-between gap-2.5">
                              <p className="min-w-0 flex-1 text-[14px] font-semibold leading-snug text-[var(--text-primary)] line-clamp-2">
                                {tx.title}
                              </p>
                              <span
                                className={`shrink-0 whitespace-nowrap text-[14.5px] font-bold tabular-nums ${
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

                            {/* Ligne 2 : Compte + Catégorie (pleine largeur) + Actions rapides */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                                {fromAcc && (
                                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-card)] px-2 py-0.5 font-medium">
                                    <span
                                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                                      style={{ backgroundColor: fromAcc.color }}
                                    />
                                    {tx.kind === "transfer"
                                      ? `${fromAcc.name} → ${toAcc?.name ?? "?"}`
                                      : fromAcc.name}
                                  </span>
                                )}
                                <span className="whitespace-nowrap">{tx.category}</span>
                                {(scope === "bank_journal" || origin === "refund") && origin !== "daily_expense" && (
                                  <span
                                    className="whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold"
                                    style={{
                                      backgroundColor: `${badge.color}22`,
                                      color: badge.color,
                                    }}
                                  >
                                    {badge.label}
                                  </span>
                                )}
                              </div>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => onEditTransaction(tx)}
                                  aria-label="Modifier cette opération"
                                  className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:text-[var(--brand-strong)]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                {confirmDeleteId === tx.id ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await onDeleteTransaction(tx.id);
                                      setConfirmDeleteId(null);
                                    }}
                                    className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[10px] font-bold text-white"
                                  >
                                    Confirmer ?
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteId(tx.id);
                                      setTimeout(() => setConfirmDeleteId(null), 4000);
                                    }}
                                    aria-label="Supprimer cette opération"
                                    className="rounded-full p-1.5 text-[var(--text-muted)] transition hover:text-[var(--red)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {tx.notes && (
                              <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                                {tx.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
