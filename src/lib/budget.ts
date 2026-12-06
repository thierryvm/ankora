import type {
  Account,
  AnnualMonthProjection,
  AppSettings,
  Commitment,
  CommitmentPhase,
  Frequency,
  MonthlySummary,
  RecurringItem,
  SavingsGoal,
  Transaction,
  UpcomingAlert,
} from "./types";

export type TransactionOrigin =
  | "daily_expense"
  | "fixed_bill"
  | "commitment"
  | "income"
  | "transfer";

/**
 * Classe chaque transaction selon son origine réelle afin de ne jamais mélanger
 * les dépenses de vie courante avec les factures fixes/lissées, les mensualités SPF,
 * les rentrées ou les virements internes.
 */
export function classifyTransactionOrigin(
  tx: Transaction,
  recurringItems: RecurringItem[] = [],
  commitments: Commitment[] = []
): TransactionOrigin {
  if (tx.kind === "income") return "income";
  if (tx.kind === "transfer") return "transfer";

  const titleLower = tx.title.trim().toLowerCase();
  const notesLower = (tx.notes || "").trim().toLowerCase();

  // 1. Mensualités d'engagements / SPF Finances (gérées dans SPF & Impôts)
  if (
    tx.category === "Engagements & Crédits" ||
    tx.tax_category === "impots_versements" ||
    notesLower.includes("plan d'apurement") ||
    notesLower.includes("mensualité enregistrée") ||
    commitments.some((c) => {
      const cTitle = c.title.trim().toLowerCase();
      return cTitle.length >= 3 && titleLower.startsWith(cTitle);
    })
  ) {
    return "commitment";
  }

  // 2. Factures fixes & échéances lissées (gérées dans Factures & Lissage)
  if (
    notesLower.includes("échéance lissée") ||
    notesLower.includes("echeance lissee") ||
    recurringItems.some((item) => {
      if (item.kind === "income") return false;
      const rTitle = item.title.trim().toLowerCase();
      if (rTitle.length < 3) return false;
      return (
        titleLower === rTitle ||
        titleLower.startsWith(`${rTitle} `) ||
        titleLower.startsWith(`${rTitle}—`) ||
        titleLower.startsWith(`${rTitle}-`)
      );
    })
  ) {
    return "fixed_bill";
  }

  // 3. Dépense réelle de vie courante
  return "daily_expense";
}

export function isDailyLivingExpense(
  tx: Transaction,
  recurringItems: RecurringItem[] = [],
  commitments: Commitment[] = []
): boolean {
  return classifyTransactionOrigin(tx, recurringItems, commitments) === "daily_expense";
}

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
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function todayBrusselsIso(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Brussels",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return getLocalIsoDate();
  }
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
  let parsed: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split("-").map(Number);
    parsed = new Date(y, m - 1, d);
  } else {
    parsed = new Date(isoDate);
  }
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

/**
 * Date locale au format YYYY-MM-DD (évite les décalages UTC entre minuit et 2h en Belgique).
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getLocalYearMonth(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/** Part du « disponible après charges » conseillée en épargne libre (mode intelligent). */
export const SMART_SAVINGS_RATIO = 0.2;
export const DEFAULT_LIVING_FLOOR = 600;

/**
 * Calcule le besoin de coussin proactif pour absorber un mois à venir plus chargé
 * (facture lissée imminente sous-provisionnée ou hausse d'engagement dans les 60 prochains jours).
 */
export function computeProactiveBuffer(
  recurringItems: RecurringItem[],
  commitments: Commitment[],
  monthlyIncome: number,
  monthlyFixedBills: number,
  monthlySmoothedProvisions: number,
  livingFloor: number
): {
  bufferAmount: number;
  tightNextMonth: boolean;
  headline: string;
  detail: string;
} {
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const msPerDay = 1000 * 60 * 60 * 24;

  // 1. Factures lissées dues dans les 60 prochains jours avec provision encore incomplète
  let shortfall60d = 0;
  const shortfallNames: string[] = [];

  for (const item of recurringItems) {
    if (!item.active || item.kind !== "smoothed_provision" || !item.next_due_date) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(item.next_due_date)) continue;
    const [y, m, d] = item.next_due_date.split("-").map(Number);
    const daysUntil = Math.round((new Date(y, m - 1, d).getTime() - todayMidnight) / msPerDay);
    if (daysUntil >= 0 && daysUntil <= 60) {
      const missing = round2(Math.max(0, item.amount - item.provisioned_so_far));
      if (missing > 1) {
        shortfall60d = round2(shortfall60d + missing);
        shortfallNames.push(item.title);
      }
    }
  }

  // 2. Comparaison avec les engagements du mois suivant (offset = 1)
  let nextMonthCommitments = 0;
  for (const c of commitments) {
    if (c.status !== "active" || c.remaining_balance <= 0) continue;
    const ordered = [...c.phases].sort((a, b) => a.phase_order - b.phase_order);
    let cursor = 0;
    for (const phase of ordered) {
      const rem = Math.max(0, phase.months_count - phase.months_paid);
      if (rem === 0) continue;
      if (1 >= cursor && 1 < cursor + rem) {
        if (!phase.is_balloon_balance) {
          nextMonthCommitments += phase.monthly_amount;
        }
        break;
      }
      cursor += rem;
    }
  }

  const nextMonthAvailable = round2(
    monthlyIncome - (monthlyFixedBills + monthlySmoothedProvisions + nextMonthCommitments)
  );
  const nextMonthDeficit = round2(Math.max(0, livingFloor - nextMonthAvailable));

  // On lisse le rattrapage sur 2 mois si nécessaire + déficit direct du mois suivant
  const rawBuffer = round2(shortfall60d / 2 + nextMonthDeficit);
  const bufferAmount = rawBuffer > 0 ? Math.ceil(rawBuffer / 5) * 5 : 0;

  if (bufferAmount > 0) {
    const reasons: string[] = [];
    if (shortfallNames.length > 0) {
      reasons.push(
        `${shortfallNames.slice(0, 2).join(" & ")} (${formatEur(shortfall60d)} à compléter sous 60 j)`
      );
    }
    if (nextMonthDeficit > 0) {
      reasons.push(`mois prochain sous votre plancher de ${formatEur(livingFloor)}`);
    }
    return {
      bufferAmount,
      tightNextMonth: true,
      headline: `Coussin proactif conseillé : +${formatEur(bufferAmount)}`,
      detail: `Anticipe ${reasons.join(" et ")} pour garder un mois suivant serein.`,
    };
  }

  return {
    bufferAmount: 0,
    tightNextMonth: false,
    headline: "Mois prochains sereins",
    detail: `Vos provisions et échéances des 60 prochains jours sont couvertes (plancher ${formatEur(livingFloor)} protégé).`,
  };
}

/**
 * Épargne libre conseillée.
 * - smart : 20 % de ce qui reste après factures, lissage et engagements + coussin proactif si un mois
 *   plus chargé arrive, sans jamais faire descendre le reste à vivre sous le plancher choisi (arrondi à 5 €).
 * - fixed / percent : objectif choisi par l'utilisateur, plafonné au disponible.
 */
export function computeRecommendedSavings(
  settings: Pick<
    AppSettings,
    "savings_target_mode" | "savings_target_amount" | "savings_target_percent" | "living_floor_amount"
  >,
  monthlyIncome: number,
  availableAfterCommitted: number,
  proactiveBufferAmount = 0
): number {
  if (availableAfterCommitted <= 0) return 0;
  if (settings.savings_target_mode === "fixed") {
    return round2(Math.min(settings.savings_target_amount, availableAfterCommitted));
  }
  if (settings.savings_target_mode === "percent") {
    return round2(
      Math.min((monthlyIncome * settings.savings_target_percent) / 100, availableAfterCommitted)
    );
  }
  const floor = Number.isFinite(settings.living_floor_amount)
    ? Math.max(0, settings.living_floor_amount)
    : DEFAULT_LIVING_FLOOR;
  const base = availableAfterCommitted * SMART_SAVINGS_RATIO + Math.max(0, proactiveBufferAmount);
  const capToKeepFloor = Math.max(0, availableAfterCommitted - floor);
  const raw = Math.min(base, capToKeepFloor);
  return Math.max(0, Math.floor(raw / 5) * 5);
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

  const livingFloor = Number.isFinite(settings.living_floor_amount)
    ? Math.max(0, settings.living_floor_amount)
    : DEFAULT_LIVING_FLOOR;

  const proactive = computeProactiveBuffer(
    activeItems,
    commitments,
    monthlyIncome,
    monthlyFixedBills,
    monthlySmoothedProvisions,
    livingFloor
  );

  const recommendedFreeSavings = computeRecommendedSavings(
    settings,
    monthlyIncome,
    availableAfterCommitted,
    proactive.bufferAmount
  );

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
    proactiveBufferAmount: proactive.bufferAmount,
    proactiveHeadline: proactive.headline,
    proactiveDetail: proactive.detail,
    proactiveNextMonthTight: proactive.tightNextMonth,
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
    const freeSavings = computeRecommendedSavings(settings, monthlyIncome, available);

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
    // Alerte affichée uniquement dans le mois précédant l'échéance (≤ 31 jours) pour éviter le bruit trop tôt
    if (daysUntil >= -7 && daysUntil <= 31) {
      const missing = round2(Math.max(0, item.amount - item.provisioned_so_far));
      alerts.push({
        id: `due-${item.id}`,
        kind: "smoothed_due",
        title: item.title,
        dueDate: item.next_due_date,
        daysUntil,
        amount: item.amount,
        provisionedSoFar: item.provisioned_so_far,
        urgency: daysUntil <= 14 ? "soon" : "upcoming",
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
    if (daysUntil >= 0 && daysUntil <= 45) {
      alerts.push({
        id: `rev-${com.id}`,
        kind: "commitment_review",
        title: `Révision · ${com.title}`,
        dueDate: com.review_date,
        daysUntil,
        amount: com.remaining_balance,
        urgency: daysUntil <= 21 ? "soon" : "upcoming",
        message: `Accord avec ${com.creditor} à renégocier avant le ${formatShortDate(com.review_date)} (solde : ${formatEur(com.remaining_balance)}).`,
      });
    }
  }

  return alerts.sort((a, b) => a.daysUntil - b.daysUntil);
}

/**
 * Calcule la mensualité recommandée pour atteindre un projet d'épargne à sa date cible.
 */
export function computeGoalMonthlyPace(goal: SavingsGoal): {
  remaining: number;
  monthsLeft: number | null;
  monthlyNeeded: number | null;
} {
  const remaining = round2(Math.max(0, goal.target_amount - goal.current_amount));
  if (remaining <= 0) {
    return { remaining: 0, monthsLeft: 0, monthlyNeeded: 0 };
  }
  if (!goal.target_date || !/^\d{4}-\d{2}-\d{2}$/.test(goal.target_date)) {
    return { remaining, monthsLeft: null, monthlyNeeded: null };
  }
  const now = new Date();
  const [y, m] = goal.target_date.split("-").map(Number);
  const diffMonths = (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
  const monthsLeft = Math.max(1, diffMonths);
  return {
    remaining,
    monthsLeft,
    monthlyNeeded: round2(remaining / monthsLeft),
  };
}

export function computeSavingsGoalsPlan(goals: SavingsGoal[] = []): {
  totalMonthlyNeeded: number;
  datedProjectsCount: number;
} {
  let totalMonthlyNeeded = 0;
  let datedProjectsCount = 0;
  for (const g of goals) {
    const pace = computeGoalMonthlyPace(g);
    if (pace.monthlyNeeded !== null && pace.monthlyNeeded > 0) {
      totalMonthlyNeeded = round2(totalMonthlyNeeded + pace.monthlyNeeded);
      datedProjectsCount += 1;
    }
  }
  return { totalMonthlyNeeded, datedProjectsCount };
}
