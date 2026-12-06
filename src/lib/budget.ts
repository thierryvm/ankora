import type {
  Account,
  AnnualMonthProjection,
  AppSettings,
  Commitment,
  CommitmentPhase,
  Frequency,
  MonthlySummary,
  RecurringItem,
  UpcomingAlert,
} from "./types";

export interface TaxCategoryMeta {
  code: string;
  label: string;
  shortLabel: string;
  ceiling?: number;
  hint: string;
  taxOnWebCode: string;
}

export function getAlimonyDeductibleRate(year: number): number {
  if (year <= 2024) return 0.8;
  if (year === 2025) return 0.7;
  if (year === 2026) return 0.6;
  return 0.5;
}

export const TAX_CATEGORIES: TaxCategoryMeta[] = [
  {
    code: "pension_alimentaire",
    label: "Pension / Rente alimentaire",
    shortLabel: "Pension alimentaire",
    hint: "Réforme fiscale Belgique : 70 % en 2025 · 60 % en 2026 · 50 % dès 2027 (bénéficiaire dans l'EEE/Suisse). Déclarez 100 % des sommes versées, le SPF applique le taux automatiquement.",
    taxOnWebCode: "Cadre VIII — 1390 / 2390",
  },
  {
    code: "epargne_pension",
    label: "Épargne-pension",
    shortLabel: "Épargne-pension",
    ceiling: 1050,
    hint: "Plafond 30 % jusqu'à 1 050 € (ou 25 % jusqu'à 1 350 €). Fiche 281.60.",
    taxOnWebCode: "Cadre X — 1361 / 2361",
  },
  {
    code: "titres_services",
    label: "Titres-services",
    shortLabel: "Titres-services",
    ceiling: 1720,
    hint: "Attestation fiscale annuelle (Pluxee / Sodexo) selon la région.",
    taxOnWebCode: "Cadre X — Titres-services",
  },
  {
    code: "dons",
    label: "Dons déductibles",
    shortLabel: "Dons",
    hint: "À partir de 40 € par institution agréée sur l'année.",
    taxOnWebCode: "Cadre X — 1394",
  },
  {
    code: "frais_pro",
    label: "Frais professionnels réels",
    shortLabel: "Frais pro",
    hint: "Matériel, bureau, déplacements, formations (à comparer au forfait légal).",
    taxOnWebCode: "Cadre IV — 1258 / 2258",
  },
  {
    code: "garde_enfants",
    label: "Frais de garde d'enfants",
    shortLabel: "Garde enfants",
    hint: "Attestation officielle de l'accueil extra-scolaire ou crèche.",
    taxOnWebCode: "Cadre X — 1384",
  },
  {
    code: "hypotheque",
    label: "Crédit hypothécaire & logement",
    shortLabel: "Hypothèque",
    hint: "Attestation 281.61 annuelle de votre organisme de crédit.",
    taxOnWebCode: "Cadre IX — Habitation",
  },
  {
    code: "impots_versements",
    label: "Versements & plan SPF Finances",
    shortLabel: "SPF Finances",
    hint: "Suivi des paiements effectués vers le SPF (plan d'apurement ou versements anticipés).",
    taxOnWebCode: "Suivi paiements SPF",
  },
];

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  monthly: "Mensuel",
  quarterly: "Trimestriel",
  semiannual: "Semestriel",
  annual: "Annuel",
};

export const FREQUENCY_DIVISOR: Record<Frequency, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
};

export function toMonthlyAmount(amount: number, frequency: Frequency): number {
  const divisor = FREQUENCY_DIVISOR[frequency] ?? 1;
  return round2(amount / divisor);
}

export function toAnnualAmount(amount: number, frequency: Frequency): number {
  const multiplier = 12 / (FREQUENCY_DIVISOR[frequency] ?? 1);
  return round2(amount * multiplier);
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatEur(value: number, compact = false): string {
  const abs = Math.abs(value);
  if (compact && abs >= 10000) {
    return `${(value / 1000).toFixed(1).replace(".", ",")} k€`;
  }
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "Non définie";
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return new Intl.DateTimeFormat("fr-BE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function getActivePhase(commitment: Commitment): CommitmentPhase | null {
  if (commitment.status !== "active" || commitment.remaining_balance <= 0) {
    return null;
  }
  const ordered = [...commitment.phases].sort((a, b) => a.phase_order - b.phase_order);
  return ordered.find((p) => p.months_paid < p.months_count) ?? ordered[ordered.length - 1] ?? null;
}

export function getMonthlyCommitmentCost(commitment: Commitment): number {
  const phase = getActivePhase(commitment);
  if (!phase) return 0;
  // Un solde final ("balloon") renégociable n'est pas traité comme une mensualité courante fixe
  if (phase.is_balloon_balance && phase.months_count === 1) {
    return 0;
  }
  return round2(Math.min(phase.monthly_amount, commitment.remaining_balance));
}

export function computeMonthlySummary(
  settings: AppSettings,
  accounts: Account[],
  recurringItems: RecurringItem[],
  commitments: Commitment[]
): MonthlySummary {
  const activeItems = recurringItems.filter((i) => i.active);

  const monthlyIncome = round2(
    activeItems
      .filter((i) => i.kind === "income")
      .reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );

  const monthlyFixedBills = round2(
    activeItems
      .filter((i) => i.kind === "fixed_bill")
      .reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );

  const monthlySmoothedProvisions = round2(
    activeItems
      .filter((i) => i.kind === "smoothed_provision")
      .reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );

  const monthlyCommitments = round2(
    commitments.reduce((sum, c) => sum + getMonthlyCommitmentCost(c), 0)
  );

  const totalCommittedOutflows = round2(
    monthlyFixedBills + monthlySmoothedProvisions + monthlyCommitments
  );

  const availableAfterCommitted = round2(monthlyIncome - totalCommittedOutflows);

  const desiredSavings =
    settings.savings_target_mode === "percent"
      ? round2((monthlyIncome * settings.savings_target_percent) / 100)
      : round2(settings.savings_target_amount);

  const recommendedFreeSavings =
    availableAfterCommitted <= 0
      ? 0
      : round2(Math.min(desiredSavings, availableAfterCommitted));

  const recommendedTransferToSavings = round2(
    monthlySmoothedProvisions + recommendedFreeSavings
  );

  const recommendedTransferToDaily = round2(
    Math.max(0, availableAfterCommitted - recommendedFreeSavings)
  );

  const totalNetWorth = round2(accounts.reduce((sum, a) => sum + a.balance, 0));

  const savingsAccountBalance = round2(
    accounts
      .filter((a) => a.role === "savings")
      .reduce((sum, a) => sum + a.balance, 0)
  );

  const totalProvisionedReserve = round2(
    activeItems
      .filter((i) => i.kind === "smoothed_provision")
      .reduce((sum, item) => sum + item.provisioned_so_far, 0)
  );

  const savingsFreePocket = round2(savingsAccountBalance - totalProvisionedReserve);

  const totalCommitmentsRemaining = round2(
    commitments
      .filter((c) => c.status === "active")
      .reduce((sum, c) => sum + c.remaining_balance, 0)
  );

  return {
    monthlyIncome,
    monthlyFixedBills,
    monthlySmoothedProvisions,
    monthlyCommitments,
    totalCommittedOutflows,
    availableAfterCommitted,
    recommendedFreeSavings,
    recommendedTransferToSavings,
    recommendedTransferToDaily,
    totalNetWorth,
    savingsAccountBalance,
    totalProvisionedReserve,
    savingsFreePocket,
    totalCommitmentsRemaining,
  };
}

export function computeAnnualProjection(
  settings: AppSettings,
  recurringItems: RecurringItem[],
  commitments: Commitment[]
): AnnualMonthProjection[] {
  const activeItems = recurringItems.filter((i) => i.active);
  const now = new Date();
  const startYear = now.getFullYear();
  const startMonth = now.getMonth();

  const monthNames = [
    "Jan",
    "Fév",
    "Mar",
    "Avr",
    "Mai",
    "Juin",
    "Juil",
    "Août",
    "Sep",
    "Oct",
    "Nov",
    "Déc",
  ];

  const fullMonthNames = [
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

  const smoothedItems = activeItems.filter((i) => i.kind === "smoothed_provision");
  const monthlyIncome = round2(
    activeItems
      .filter((i) => i.kind === "income")
      .reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );
  const monthlyFixedBills = round2(
    activeItems
      .filter((i) => i.kind === "fixed_bill")
      .reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );
  const monthlySmoothed = round2(
    smoothedItems.reduce((sum, item) => sum + toMonthlyAmount(item.amount, item.frequency), 0)
  );

  const projections: AnnualMonthProjection[] = [];

  for (let offset = 0; offset < 12; offset++) {
    const targetDate = new Date(startYear, startMonth + offset, 1);
    const y = targetDate.getFullYear();
    const m = targetDate.getMonth();
    const yearMonth = `${y}-${String(m + 1).padStart(2, "0")}`;

    let commitmentsDue = 0;
    const balloonReviewAlerts: string[] = [];

    for (const c of commitments) {
      if (c.status !== "active" || c.remaining_balance <= 0) continue;
      const ordered = [...c.phases].sort((a, b) => a.phase_order - b.phase_order);
      let monthsCursor = 0;
      for (const phase of ordered) {
        const remainingInPhase = Math.max(0, phase.months_count - phase.months_paid);
        if (remainingInPhase === 0) continue;
        if (offset >= monthsCursor && offset < monthsCursor + remainingInPhase) {
          if (phase.is_balloon_balance) {
            balloonReviewAlerts.push(
              `${c.title} : révision / solde de ${formatEur(phase.monthly_amount)}`
            );
          } else {
            commitmentsDue += phase.monthly_amount;
          }
          break;
        }
        monthsCursor += remainingInPhase;
      }
    }

    let annualBillsDueAmount = 0;
    const annualBillsNames: string[] = [];
    const annualBillsDetails: { title: string; amount: number; frequency: Frequency }[] = [];

    for (const item of smoothedItems) {
      if (!item.next_due_date || !/^\d{4}-\d{2}-\d{2}$/.test(item.next_due_date)) continue;
      const [dueY, dueM] = item.next_due_date.split("-").map(Number);
      const step = FREQUENCY_DIVISOR[item.frequency];
      const diffMonths = (y - dueY) * 12 + (m - (dueM - 1));
      if (diffMonths >= 0 && diffMonths % step === 0) {
        annualBillsDueAmount += item.amount;
        annualBillsNames.push(item.title);
        annualBillsDetails.push({
          title: item.title,
          amount: item.amount,
          frequency: item.frequency,
        });
      }
    }

    const totalCommitted = round2(monthlyFixedBills + monthlySmoothed + commitmentsDue);
    const available = round2(monthlyIncome - totalCommitted);
    const desiredSavings =
      settings.savings_target_mode === "percent"
        ? round2((monthlyIncome * settings.savings_target_percent) / 100)
        : round2(settings.savings_target_amount);
    const freeSavings = available > 0 ? round2(Math.min(desiredSavings, available)) : 0;

    projections.push({
      monthIndex: offset,
      monthLabel: `${monthNames[m]} ${String(y).slice(-2)}`,
      fullMonthLabel: `${fullMonthNames[m]} ${y}`,
      yearMonth,
      income: monthlyIncome,
      fixedBills: monthlyFixedBills,
      smoothedTransfer: monthlySmoothed,
      commitmentsDue: round2(commitmentsDue),
      totalCommitted,
      freeSavings,
      transferToSavings: round2(monthlySmoothed + freeSavings),
      annualBillsDueCount: annualBillsNames.length,
      annualBillsDueAmount: round2(annualBillsDueAmount),
      annualBillsNames,
      annualBillsDetails,
      balloonReviewAlerts,
      remainingForDaily: round2(Math.max(0, available - freeSavings)),
    });
  }

  return projections;
}

export function computeUpcomingAlerts(
  recurringItems: RecurringItem[],
  commitments: Commitment[]
): UpcomingAlert[] {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 1000 * 60 * 60 * 24;
  const alerts: UpcomingAlert[] = [];

  for (const item of recurringItems) {
    if (!item.active || item.kind !== "smoothed_provision" || !item.next_due_date) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.next_due_date)) continue;
    const [y, m, d] = item.next_due_date.split("-").map(Number);
    const targetTime = new Date(y, m - 1, d).getTime();
    const daysUntil = Math.round((targetTime - todayMidnight) / msPerDay);
    if (daysUntil >= -7 && daysUntil <= 120) {
      const missing = round2(Math.max(0, item.amount - item.provisioned_so_far));
      alerts.push({
        id: `due-${item.id}`,
        kind: "smoothed_due",
        title: item.title,
        dueDate: item.next_due_date,
        daysUntil,
        amount: item.amount,
        provisionedSoFar: item.provisioned_so_far,
        urgency: daysUntil <= 45 ? "soon" : "upcoming",
        message:
          missing > 0.5
            ? `Pensez à rapatrier ${formatEur(item.amount)} vers votre compte principal (${formatEur(item.provisioned_so_far)} provisionnés, il manque ${formatEur(missing)}).`
            : `Provision complète (${formatEur(item.provisioned_so_far)} prêts) : rapatriez ${formatEur(item.amount)} de l'épargne vers votre compte principal.`,
      });
    }
  }

  for (const com of commitments) {
    if (com.status !== "active" || !com.review_date) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(com.review_date)) continue;
    const [y, m, d] = com.review_date.split("-").map(Number);
    const targetTime = new Date(y, m - 1, d).getTime();
    const daysUntil = Math.round((targetTime - todayMidnight) / msPerDay);
    if (daysUntil >= 0 && daysUntil <= 120) {
      alerts.push({
        id: `rev-${com.id}`,
        kind: "commitment_review",
        title: `Révision · ${com.title}`,
        dueDate: com.review_date,
        daysUntil,
        amount: com.remaining_balance,
        urgency: daysUntil <= 45 ? "soon" : "upcoming",
        message: `Accord avec ${com.creditor} à renégocier avant le ${formatShortDate(com.review_date)} (solde : ${formatEur(com.remaining_balance)}).`,
      });
    }
  }

  return alerts.sort((a, b) => a.daysUntil - b.daysUntil);
}
