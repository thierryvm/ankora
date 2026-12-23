import { classifyTransactionOrigin, formatEur, isDailyLivingExpense, round2 } from "./budget";
import { SMART_CATEGORIES, resolveCategoryId } from "./smart-categories";
import type { BootstrapPayload, MonthlySummary, RecurringItem } from "./types";

export interface FinancialHealth {
  /** Null while no income is known: every ratio below would be meaningless. */
  score: number | null;
  breakdown: { label: string; pts: number }[];
  strengths: string[];
  warnings: string[];
}

type SpendingData = Pick<
  BootstrapPayload,
  "transactions" | "accounts" | "recurringItems" | "commitments"
>;

/** Cash taken out during one month, and how much of it was then noted as purchases. */
export function computeCashUse(data: SpendingData, yearMonth: string) {
  const cashIds = new Set(data.accounts.filter((a) => a.role === "cash").map((a) => a.id));
  let withdrawn = 0;
  let noted = 0;
  for (const tx of data.transactions) {
    if (!tx.occurred_on.startsWith(yearMonth)) continue;
    const toWallet =
      tx.kind === "transfer" && tx.to_account_id !== null && cashIds.has(tx.to_account_id);
    if (toWallet || classifyTransactionOrigin(tx, data) === "cash_withdrawal") {
      withdrawn = round2(withdrawn + tx.amount);
    } else if (tx.kind === "expense" && tx.account_id !== null && cashIds.has(tx.account_id)) {
      noted = round2(noted + tx.amount);
    }
  }
  return { withdrawn, noted, toNote: round2(Math.max(0, withdrawn - noted)) };
}

/** The categories an envelope can follow: the standard ones, then those of the user. */
export function listEnvelopeCategories(data: SpendingData): string[] {
  const standard = SMART_CATEGORIES.map((c) => c.id);
  const personal = data.transactions
    .filter((tx) => isDailyLivingExpense(tx, data))
    .map((tx) => resolveCategoryId(tx.category));
  return [
    ...standard,
    ...[...new Set(personal)]
      .filter((category) => category && !standard.includes(category))
      .sort((a, b) => a.localeCompare(b, "fr")),
  ];
}

/** Daily spending of one month, grouped by the category an envelope can follow. */
export function computeEnvelopeSpending(
  data: SpendingData,
  yearMonth: string
): Map<string, number> {
  const spent = new Map<string, number>();
  for (const tx of data.transactions) {
    if (!tx.occurred_on.startsWith(yearMonth)) continue;
    if (!isDailyLivingExpense(tx, data)) continue;
    const category = resolveCategoryId(tx.category);
    spent.set(category, round2((spent.get(category) ?? 0) + tx.amount));
  }
  return spent;
}

/**
 * Shares of the income going to needs, daily life, and savings or debts.
 * They add up to 100 % (largest remainder), or to more when the month is in deficit.
 */
export function computeBudgetShares(summary: MonthlySummary): [number, number, number] {
  const income = summary.monthlyIncome;
  if (income <= 0) return [0, 0, 0];
  const exact = [
    summary.monthlyFixedBills + summary.monthlySmoothedProvisions,
    summary.recommendedTransferToDaily,
    summary.recommendedFreeSavings + summary.monthlyCommitments,
  ].map((amount) => (Math.max(0, amount) / income) * 100);
  const shares = exact.map(Math.floor);
  const missing = Math.round(exact.reduce((s, v) => s + v, 0)) - shares.reduce((s, v) => s + v, 0);
  exact
    .map((value, index) => ({ index, rest: value - shares[index] }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, Math.max(0, missing))
    .forEach(({ index }) => (shares[index] += 1));
  return [shares[0], shares[1], shares[2]];
}

function computePoints(summary: MonthlySummary, recurringItems: RecurringItem[]) {
  const income = summary.monthlyIncome;
  const fixedRatio = (summary.monthlyFixedBills + summary.monthlySmoothedProvisions) / income;
  const savingsRatio = summary.recommendedFreeSavings / income;
  const smoothTarget = recurringItems
    .filter((i) => i.kind === "smoothed_provision" && i.active)
    .reduce((s, i) => s + i.amount, 0);
  const coverage = smoothTarget > 0 ? summary.totalProvisionedReserve / smoothTarget : 1;
  const pocket = summary.savingsFreePocket;

  const breakdown = [
    { label: "Base", pts: 50 },
    { label: "Charges fixes", pts: fixedRatio <= 0.5 ? 18 : fixedRatio <= 0.6 ? 10 : -8 },
    { label: "Épargne", pts: savingsRatio >= 0.1 ? 15 : savingsRatio >= 0.05 ? 8 : 0 },
    { label: "Provisions", pts: coverage >= 0.5 ? 10 : 4 },
    {
      label: "Coussin libre",
      pts: pocket >= summary.monthlyFixedBills ? 10 : pocket > 0 ? 5 : -12,
    },
  ];
  if (summary.monthlyCommitments / income > 0.15) {
    breakdown.push({ label: "Engagements > 15 %", pts: -8 });
  }
  return { fixedRatio, savingsRatio, breakdown };
}

/** Score out of 100 shown in « Analyse & Santé », with the reasons behind it. */
export function computeFinancialHealth(
  summary: MonthlySummary,
  recurringItems: RecurringItem[]
): FinancialHealth {
  const strengths: string[] = [];
  const warnings: string[] = [];
  let score: number | null = null;
  let breakdown: FinancialHealth["breakdown"] = [];

  if (summary.monthlyIncome > 0) {
    const points = computePoints(summary, recurringItems);
    const { fixedRatio, savingsRatio } = points;
    breakdown = points.breakdown;
    const total = breakdown.reduce((s, b) => s + b.pts, 0);
    score = Math.max(15, Math.min(98, total));

    if (savingsRatio >= 0.06) {
      strengths.push(
        `Épargne libre équilibrée : ${Math.round(savingsRatio * 100)} % de tes rentrées (${formatEur(summary.recommendedFreeSavings)}/mois).`
      );
    } else {
      warnings.push(
        `Épargne libre modeste (${Math.round(savingsRatio * 100)} %). Repère confortable : 8 à 15 %.`
      );
    }
    if (fixedRatio > 0.55) {
      warnings.push(
        `Charges fixes & lissage à ${Math.round(fixedRatio * 100)} % des rentrées (repère idéal : ≤ 50 %).`
      );
    } else {
      strengths.push(
        `Poids maîtrisé des charges fixes et du lissage (${Math.round(fixedRatio * 100)} %).`
      );
    }
  } else {
    warnings.push("Ajoute tes rentrées dans Factures : sans elles, aucun score n'est possible.");
  }

  if (summary.savingsFreePocket > 0) {
    strengths.push(
      `Épargne libre (${formatEur(summary.savingsFreePocket)}) protégée au-delà de tes provisions (${formatEur(summary.totalProvisionedReserve)}).`
    );
  } else if (summary.savingsFreePocket < 0) {
    warnings.push("Le solde épargne ne couvre pas encore l'ensemble des provisions déjà cumulées.");
  } else {
    warnings.push("Pas encore d'épargne libre au-delà de tes provisions.");
  }

  if (summary.totalCommitmentsRemaining > 0) {
    warnings.push(
      `Engagements en cours (SPF / crédits) : ${formatEur(summary.totalCommitmentsRemaining)} restants à suivre.`
    );
  } else {
    strengths.push("Aucun restant dû d'engagement ou de crédit.");
  }

  return { score, breakdown, strengths, warnings };
}
