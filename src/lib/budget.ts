import type {
  Account,
  AnnualMonthProjection,
  AppSettings,
  BootstrapPayload,
  Commitment,
  CommitmentPhase,
  Frequency,
  MonthlySummary,
  RecurringItem,
  SavingsGoal,
  Transaction,
  UpcomingAlert,
} from "./types";
import { isCashWithdrawal } from "./cash-withdrawals";
import { isRefund } from "./refunds";
import { isTrackedLoanDebit } from "./tracked-loans";

export type TransactionOrigin =
  | "daily_expense"
  | "fixed_bill"
  | "commitment"
  | "cash_withdrawal"
  | "income"
  | "refund"
  | "transfer";

/** What is needed to tell a daily purchase from a bill, a debt or a cash withdrawal. */
export type OriginContext = Pick<
  BootstrapPayload,
  "accounts" | "recurringItems" | "commitments" | "trackedLoans"
>;

/**
 * Classe chaque transaction selon son origine réelle afin de ne jamais mélanger
 * les dépenses de vie courante avec les factures fixes/lissées, les mensualités SPF,
 * les rentrées ou les virements internes.
 */
export function classifyTransactionOrigin(
  tx: Transaction,
  { accounts, recurringItems, commitments, trackedLoans = [] }: OriginContext
): TransactionOrigin {
  if (tx.kind === "income") return isRefund(tx, [...recurringItems, ...trackedLoans]) ? "refund" : "income";
  if (tx.kind === "transfer") return "transfer";

  // Un retrait n'est pas encore une dépense : seul l'achat noté depuis les espèces compte
  const paidInCash = accounts.some((a) => a.role === "cash" && a.id === tx.account_id);
  if (!paidInCash && isCashWithdrawal(tx)) return "cash_withdrawal";

  const titleLower = tx.title.trim().toLowerCase();
  const notesLower = (tx.notes || "").trim().toLowerCase();

  // 1. Mensualités d'engagements / SPF Finances (gérées dans SPF & Impôts)
  if (
    isTrackedLoanDebit(tx, trackedLoans) ||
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
    notesLower.includes("pointage facture") ||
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
  context: OriginContext
): boolean {
  return classifyTransactionOrigin(tx, context) === "daily_expense";
}

export interface TaxCategoryMeta {
  code: string;
  label: string;
  shortLabel: string;
  ceiling?: number;
  ceilingExtended?: number;
  hint: string;
  taxOnWebCode: string;
  copyCode: string;
  ficheRef: string;
  benefitRate?: number;
}

export function getAlimonyDeductibleRate(year: number): number {
  if (year <= 2024) return 0.8;
  if (year === 2025) return 0.7;
  if (year === 2026) return 0.6;
  return 0.5;
}

export function getEmployeeFlatExpenseCap(year: number): number {
  if (year <= 2024) return 5750;
  if (year === 2025) return 5930;
  return 6070;
}

/**
 * Estime de façon prudente et indicative l'avantage fiscal belge pour une rubrique donnée
 * (hors additionnels communaux — ne remplace pas Tax-Calc / SPF Finances).
 */
export function estimateTaxCategoryBenefit(
  code: string,
  total: number,
  year: number
): { estimatedSaving: number; note: string | null; warning: string | null } {
  if (total <= 0) return { estimatedSaving: 0, note: null, warning: null };

  switch (code) {
    case "pension_alimentaire": {
      const rate = getAlimonyDeductibleRate(year);
      const deductibleBase = round2(total * rate);
      return {
        estimatedSaving: 0,
        note: `Base déductible ${year} (${Math.round(rate * 100)} % SPF) : ${formatEur(deductibleBase)} (réduit ton revenu imposable à ton taux marginal)`,
        warning: null,
      };
    }
    case "epargne_pension": {
      if (total <= 1050) {
        return {
          estimatedSaving: round2(total * 0.3),
          note: `Réduction estimée 30 % : ${formatEur(round2(total * 0.3))}`,
          warning: null,
        };
      }
      if (total > 1050 && total <= 1260) {
        const at25 = round2(total * 0.25);
        return {
          estimatedSaving: at25,
          note: `Réduction estimée 25 % : ${formatEur(at25)}`,
          warning:
            "Zone piège fiscal (1 051 € à 1 260 €) : à 25 %, l'avantage est inférieur au plafond de 1 050 € à 30 % (315 €). Reste à 1 050 € ou dépasse 1 260 €.",
        };
      }
      const capped = Math.min(total, 1350);
      return {
        estimatedSaving: round2(capped * 0.25),
        note: `Plafond majoré 25 % (max 1 350 €) : ${formatEur(round2(capped * 0.25))}`,
        warning: null,
      };
    }
    case "epargne_long_terme": {
      const capped = Math.min(total, 2450);
      return {
        estimatedSaving: round2(capped * 0.3),
        note: `Réduction estimée 30 % (plafond max 2 450 €) : ${formatEur(round2(capped * 0.3))}`,
        warning: null,
      };
    }
    case "dividendes_exoneres": {
      const capped = Math.min(total, 833);
      return {
        estimatedSaving: round2(capped * 0.3),
        note: `Précompte mobilier récupérable (30 % sur max 833 €) : ${formatEur(round2(capped * 0.3))}`,
        warning: null,
      };
    }
    case "garde_enfants": {
      return {
        estimatedSaving: round2(total * 0.45),
        note: `Réduction estimée 45 % (dans la limite du plafond journalier SPF) : ${formatEur(round2(total * 0.45))}`,
        warning: null,
      };
    }
    case "dons": {
      if (total < 40) {
        return {
          estimatedSaving: 0,
          note: null,
          warning: "Seuil minimum de 40 € par institution agréée sur l'année requis pour ouvrir droit à la réduction.",
        };
      }
      return {
        estimatedSaving: round2(total * 0.3),
        note: `Réduction estimée 30 % (réforme fédérale) : ${formatEur(round2(total * 0.3))}`,
        warning: null,
      };
    }
    case "frais_pro": {
      const flatCap = getEmployeeFlatExpenseCap(year);
      if (total <= flatCap) {
        return {
          estimatedSaving: 0,
          note: `Inférieur au forfait légal salarié (${formatEur(flatCap)} en ${year})`,
          warning: `Conseil comptable : le forfait automatique (${formatEur(flatCap)}) reste plus avantageux que tes frais réels saisis. Ne remplis pas le code 1258 sauf dépassement prouvé.`,
        };
      }
      return {
        estimatedSaving: 0,
        note: `Supérieur au forfait salarié (${formatEur(flatCap)}) : les frais réels deviennent intéressants (+${formatEur(round2(total - flatCap))}).`,
        warning: null,
      };
    }
    default:
      return { estimatedSaving: 0, note: null, warning: null };
  }
}

export const TAX_CATEGORIES: TaxCategoryMeta[] = [
  {
    code: "pension_alimentaire",
    label: "Pension / Rente alimentaire",
    shortLabel: "Pension alimentaire",
    hint: "Réforme fiscale Belgique : 70 % en 2025 · 60 % en 2026 · 50 % dès 2027 (bénéficiaire dans l'EEE/Suisse). Déclare 100 % des sommes versées, le SPF applique le taux automatiquement.",
    taxOnWebCode: "Cadre VIII — 1390 / 2390",
    copyCode: "1390",
    ficheRef: "Preuves de paiement + jugement/convention",
  },
  {
    code: "epargne_pension",
    label: "Épargne-pension (3e pilier)",
    shortLabel: "Épargne-pension",
    ceiling: 1050,
    ceilingExtended: 1350,
    benefitRate: 0.3,
    hint: "30 % jusqu'à 1 050 € (max 315 €) ou 25 % jusqu'à 1 350 € (max 337,50 €). Évite la zone 1 051–1 260 €.",
    taxOnWebCode: "Cadre X — 1361 / 2361",
    copyCode: "1361",
    ficheRef: "Fiche 281.60",
  },
  {
    code: "epargne_long_terme",
    label: "Assurance-vie / Épargne à long terme",
    shortLabel: "Assurance-vie",
    ceiling: 2450,
    benefitRate: 0.3,
    hint: "Assurance-vie individuelle (Branche 21/23) cumulable avec l'épargne-pension. 30 % jusqu'à 2 450 € (max 6 % du revenu net + 183,60 €), sous réserve que le panier fiscal ne soit pas déjà saturé par un crédit hypothécaire.",
    taxOnWebCode: "Cadre IX — 1353 / 2353",
    copyCode: "1353",
    ficheRef: "Fiche 281.61",
  },
  {
    code: "dividendes_exoneres",
    label: "Dividendes (récup. précompte mobilier)",
    shortLabel: "Dividendes",
    ceiling: 833,
    benefitRate: 0.3,
    hint: "Actions ordinaires (hors fonds/SICAV) : récupère 30 % de précompte retenu jusqu'à 833 € de dividendes (max 249,90 € remboursés). Saisis le précompte retenu au code 1437.",
    taxOnWebCode: "Cadre VII — 1437 / 2437",
    copyCode: "1437",
    ficheRef: "Relevés banque / courtier",
  },
  {
    code: "garde_enfants",
    label: "Frais de garde d'enfants (< 14 ans)",
    shortLabel: "Garde enfants",
    benefitRate: 0.45,
    hint: "Crèche, garderie scolaire, stages reconnus : réduction de 45 % plafonnée par jour et par enfant (~16,90–17,30 €/jour).",
    taxOnWebCode: "Cadre X — 1384 / 2384",
    copyCode: "1384",
    ficheRef: "Fiche 281.86",
  },
  {
    code: "dons",
    label: "Dons à des institutions agréées",
    shortLabel: "Dons",
    benefitRate: 0.3,
    hint: "À partir de 40 € par an par institution agréée (ONG, fondations, associations reconnues). Réduction de 30 %.",
    taxOnWebCode: "Cadre X — 1394 / 2394",
    copyCode: "1394",
    ficheRef: "Attestation fiscale don",
  },
  {
    code: "titres_services",
    label: "Titres-services (Wallonie / Bruxelles)",
    shortLabel: "Titres-services",
    ceiling: 1500,
    hint: "Wallonie : 0,90 €/titre (max 150 titres/an) · Bruxelles : selon barème régional · Supprimé en Flandre depuis le 01/01/2025.",
    taxOnWebCode: "Cadre X — 3366 / 4366",
    copyCode: "3366",
    ficheRef: "Attestation Pluxee / Sodexo",
  },
  {
    code: "frais_pro",
    label: "Frais professionnels réels",
    shortLabel: "Frais pro",
    hint: "Matériel, bureau, trajets, formations : uniquement intéressant si supérieur au forfait légal salarié (5 930 € en 2025 · 6 070 € en 2026).",
    taxOnWebCode: "Cadre IV — 1258 / 2258",
    copyCode: "1258",
    ficheRef: "Factures & justificatifs pro",
  },
  {
    code: "hypotheque",
    label: "Crédit hypothécaire & logement",
    shortLabel: "Hypothèque",
    hint: "Chèque Habitat / Bonus logement / Intérêts selon région et date de conclusion du crédit.",
    taxOnWebCode: "Cadre IX — Habitation",
    copyCode: "3370",
    ficheRef: "Fiche 281.60 / 281.61",
  },
  {
    code: "impots_versements",
    label: "Versements & plan SPF Finances",
    shortLabel: "SPF Finances",
    hint: "Suivi de trésorerie des paiements vers le SPF (plan d'apurement ou versements anticipés — non déductible).",
    taxOnWebCode: "Suivi paiements SPF",
    copyCode: "SPF",
    ficheRef: "Extraits bancaires / MyMinfin",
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
    return `${(value / 1000).toFixed(1).replace(".", ",")}\u00A0k€`;
  }
  const formatted = new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  // Empêche le symbole € et les milliers de passer seuls à la ligne sur mobile
  return formatted.replace(/[\s\u202F]+€/g, "\u00A0€").replace(/(\d)\s+(?=\d)/g, "$1\u00A0");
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

export interface CommitmentScheduleSlot {
  yearMonth: string;
  amount: number;
  isBalloon: boolean;
  isPaid: boolean;
  phaseLabel: string;
  installmentIndex: number;
  renegotiationPlanned: boolean;
}

export interface CommitmentSchedule {
  slots: CommitmentScheduleSlot[];
  byYearMonth: Map<string, CommitmentScheduleSlot[]>;
  regularPaid: number;
  regularCount: number;
  totalPaid: number;
  totalInstallments: number;
  hasBalloon: boolean;
  balloonAmount: number;
  balloonYearMonth: string | null;
  balloonDate: string | null;
  lastRegularYearMonth: string | null;
  lastRegularMonthLabel: string | null;
  balloonMonthLabel: string | null;
  renegotiationLabel: string | null;
}

const SHORT_MONTHS_LOWER = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

function addMonthsYm(year: number, monthIndex0: number, delta: number): string {
  const d = new Date(year, monthIndex0 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatYmShortFr(ym: string | null | undefined): string | null {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return null;
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m || m < 1 || m > 12) return null;
  return `${SHORT_MONTHS_LOWER[m - 1]} ${y}`;
}

/**
 * Source unique de vérité pour l'échéancier calendrier d'un engagement (plan SPF, crédit…).
 * Aligne le tableau de bord, Factures, Engagements & SPF et la Projection 12 mois sur les mêmes mois.
 */
export function buildCommitmentSchedule(
  commitment: Commitment,
  referenceDate: Date = new Date()
): CommitmentSchedule {
  const ordered = [...commitment.phases].sort((a, b) => a.phase_order - b.phase_order);
  const paidSet = new Set(commitment.paid_months ?? []);
  const slots: CommitmentScheduleSlot[] = [];
  const byYearMonth = new Map<string, CommitmentScheduleSlot[]>();

  let regularPaid = 0;
  let regularCount = 0;
  let totalPaid = 0;
  let totalInstallments = 0;
  let hasBalloon = false;
  let balloonAmount = 0;
  let balloonYearMonth: string | null = null;
  let balloonDate: string | null = null;
  let lastRegularYearMonth: string | null = null;

  let cursorYear = referenceDate.getFullYear();
  let cursorMonth = referenceDate.getMonth();
  let cursorInitialized = false;

  const parseIsoYm = (iso: string | null | undefined): { y: number; m0: number } | null => {
    if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null;
    const y = Number(iso.slice(0, 4));
    const m = Number(iso.slice(5, 7));
    if (!y || !m || m < 1 || m > 12) return null;
    return { y, m0: m - 1 };
  };

  let runningIndex = 0;

  for (const phase of ordered) {
    const count = Math.max(0, phase.months_count);
    const paidInPhase = Math.max(0, Math.min(count, phase.months_paid));
    totalInstallments += count;
    totalPaid += paidInPhase;

    if (phase.is_balloon_balance) {
      hasBalloon = true;
      balloonAmount = round2(phase.monthly_amount);
      const explicitDate = phase.start_date || commitment.review_date || null;
      balloonDate = explicitDate;
      const explicitYm = parseIsoYm(explicitDate);
      const ym = explicitYm
        ? `${explicitYm.y}-${String(explicitYm.m0 + 1).padStart(2, "0")}`
        : addMonthsYm(cursorYear, cursorMonth, 0);
      balloonYearMonth = ym;
      runningIndex += 1;

      const slot: CommitmentScheduleSlot = {
        yearMonth: ym,
        amount: balloonAmount,
        isBalloon: true,
        isPaid: paidInPhase >= 1 || paidSet.has(ym),
        phaseLabel: phase.label,
        installmentIndex: runningIndex,
        renegotiationPlanned: Boolean(commitment.renegotiable),
      };
      slots.push(slot);
      byYearMonth.set(ym, [...(byYearMonth.get(ym) ?? []), slot]);

      const nextBase = parseIsoYm(ym);
      if (nextBase) {
        const nextD = new Date(nextBase.y, nextBase.m0 + 1, 1);
        cursorYear = nextD.getFullYear();
        cursorMonth = nextD.getMonth();
        cursorInitialized = true;
      }
      continue;
    }

    regularCount += count;
    regularPaid += paidInPhase;

    const explicitStart = parseIsoYm(phase.start_date);
    if (explicitStart) {
      cursorYear = explicitStart.y;
      cursorMonth = explicitStart.m0;
      cursorInitialized = true;
    } else if (!cursorInitialized) {
      const sortedPaid = [...paidSet].filter((s) => /^\d{4}-\d{2}$/.test(s)).sort();
      const earliestPaid = sortedPaid[0] ? parseIsoYm(sortedPaid[0]) : null;
      if (earliestPaid) {
        cursorYear = earliestPaid.y;
        cursorMonth = earliestPaid.m0;
      } else if (paidInPhase > 0) {
        const curYm = getLocalYearMonth(referenceDate);
        const shiftBack = paidSet.has(curYm) ? paidInPhase - 1 : paidInPhase;
        const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - shiftBack, 1);
        cursorYear = d.getFullYear();
        cursorMonth = d.getMonth();
      }
      cursorInitialized = true;
    }

    for (let i = 0; i < count; i++) {
      const ym = addMonthsYm(cursorYear, cursorMonth, i);
      runningIndex += 1;
      const isPaid = i < paidInPhase || paidSet.has(ym);
      const slot: CommitmentScheduleSlot = {
        yearMonth: ym,
        amount: round2(phase.monthly_amount),
        isBalloon: false,
        isPaid,
        phaseLabel: phase.label,
        installmentIndex: runningIndex,
        renegotiationPlanned: false,
      };
      slots.push(slot);
      byYearMonth.set(ym, [...(byYearMonth.get(ym) ?? []), slot]);
      lastRegularYearMonth = ym;
    }

    const afterD = new Date(cursorYear, cursorMonth + count, 1);
    cursorYear = afterD.getFullYear();
    cursorMonth = afterD.getMonth();
  }

  const lastRegularMonthLabel = formatYmShortFr(lastRegularYearMonth);
  const balloonMonthLabel = formatYmShortFr(balloonYearMonth);
  const renegotiationLabel =
    hasBalloon && commitment.renegotiable
      ? balloonDate
        ? `Renégociation prévue avant le ${formatShortDate(balloonDate)}`
        : balloonMonthLabel
          ? `Renégociation prévue (${balloonMonthLabel})`
          : "Renégociation prévue"
      : null;

  return {
    slots,
    byYearMonth,
    regularPaid,
    regularCount,
    totalPaid,
    totalInstallments,
    hasBalloon,
    balloonAmount,
    balloonYearMonth,
    balloonDate,
    lastRegularYearMonth,
    lastRegularMonthLabel,
    balloonMonthLabel,
    renegotiationLabel,
  };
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

  // 2. Comparaison avec les engagements du mois suivant (source unique calendrier)
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonthYm = `${nextMonthDate.getFullYear()}-${String(nextMonthDate.getMonth() + 1).padStart(2, "0")}`;
  let nextMonthCommitments = 0;
  for (const c of commitments) {
    if (c.status !== "active" || c.remaining_balance <= 0) continue;
    const schedule = buildCommitmentSchedule(c, now);
    const nextSlots = schedule.byYearMonth.get(nextMonthYm) ?? [];
    for (const slot of nextSlots) {
      if (!slot.isBalloon) {
        nextMonthCommitments += slot.amount;
      }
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
      reasons.push(`mois prochain sous ton plancher de ${formatEur(livingFloor)}`);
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
    detail: `Tes provisions et échéances des 60 prochains jours sont couvertes (plancher ${formatEur(livingFloor)} protégé).`,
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

  const commitmentSchedules = commitments
    .filter((c) => c.status === "active" && c.remaining_balance > 0)
    .map((c) => ({ commitment: c, schedule: buildCommitmentSchedule(c, now) }));

  for (let offset = 0; offset < 12; offset++) {
    const targetDate = new Date(startYear, startMonth + offset, 1);
    const y = targetDate.getFullYear();
    const m = targetDate.getMonth();
    const yearMonth = `${y}-${String(m + 1).padStart(2, "0")}`;

    let commitmentsDue = 0;
    const balloonReviewAlerts: string[] = [];

    for (const { commitment: c, schedule } of commitmentSchedules) {
      const monthSlots = schedule.byYearMonth.get(yearMonth) ?? [];
      for (const slot of monthSlots) {
        if (slot.isBalloon) {
          balloonReviewAlerts.push(
            slot.renegotiationPlanned
              ? `${c.title} : renégociation prévue (solde final ${formatEur(slot.amount)})`
              : `${c.title} : solde final de ${formatEur(slot.amount)}`
          );
        } else {
          commitmentsDue += slot.amount;
        }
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
            ? `Pense à rapatrier ${formatEur(item.amount)} vers ton compte principal (${formatEur(item.provisioned_so_far)} provisionnés, il manque ${formatEur(missing)}).`
            : `Provision complète (${formatEur(item.provisioned_so_far)} prêts) : rapatrie ${formatEur(item.amount)} de l'épargne vers ton compte principal.`,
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
        message: `Accord avec ${com.creditor} à renégocier avant le ${formatShortDate(com.review_date)} (restant dû : ${formatEur(com.remaining_balance)}).`,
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
