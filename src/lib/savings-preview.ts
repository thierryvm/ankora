import {
  computeAnnualProjection,
  computeMonthlySummary,
  computeRecommendedSavings,
  round2,
  SMART_SAVINGS_RATIO,
} from "@/lib/budget";
import type { BootstrapPayload } from "@/lib/types";
import type { SavingsPatch } from "@/lib/use-savings-draft";

/** What a savings strategy would give, this month and over a year, before it is saved. */
export function previewSavings(data: BootstrapPayload, patch: SavingsPatch) {
  const summary = computeMonthlySummary(
    data.settings,
    data.accounts,
    data.recurringItems,
    data.commitments
  );
  const maxSafe = Math.max(0, summary.availableAfterCommitted);
  const previewSettings = { ...data.settings, ...patch };
  const effective = computeRecommendedSavings(
    previewSettings,
    summary.monthlyIncome,
    summary.availableAfterCommitted,
    summary.proactiveBufferAmount
  );
  const rawSmart20 = round2(Math.max(0, summary.availableAfterCommitted) * SMART_SAVINGS_RATIO);
  const rawSmartUncapped = Math.max(
    0,
    Math.floor((rawSmart20 + Math.max(0, summary.proactiveBufferAmount)) / 5) * 5
  );
  const cappedByFloor =
    patch.savings_target_mode === "smart" &&
    summary.availableAfterCommitted > 0 &&
    effective < rawSmartUncapped;
  const annualProjMonths = computeAnnualProjection(
    previewSettings,
    data.recurringItems,
    data.commitments
  );
  const annualProjection = round2(
    annualProjMonths.reduce((s, m) => s + m.freeSavings, 0)
  );
  const planned =
    patch.savings_target_mode === "smart"
      ? effective
      : patch.savings_target_mode === "percent"
        ? round2((summary.monthlyIncome * patch.savings_target_percent) / 100)
        : round2(patch.savings_target_amount);
  const livingLeft = round2(Math.max(0, maxSafe - effective));
  const rate = summary.monthlyIncome > 0 ? round2((effective / summary.monthlyIncome) * 100) : 0;
  return {
    available: summary.availableAfterCommitted,
    maxSafe,
    planned,
    effective,
    rawSmart20,
    rawSmartUncapped,
    cappedByFloor,
    annualProjection,
    livingLeft,
    rate,
    exceedsBudget: patch.savings_target_mode !== "smart" && planned > maxSafe,
  };
}
