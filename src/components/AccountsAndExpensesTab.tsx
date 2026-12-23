"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Upload,
  ShieldCheck,
  Pencil,
  Target,
  CheckCircle2,
  ArrowRight,
  X,
  FileText,
  AlertTriangle,
  Banknote,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import type { QuickExpensePreset } from "./QuickExpenseSheet";
import { CategoryIcon, GOAL_ICON_OPTIONS, GoalIcon } from "./CategoryIcon";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { BankColorPicker, detectBankPreset } from "./BankColorPicker";
import {
  BankCardVisual,
  CARD_NETWORK_OPTIONS,
  CARD_TIER_OPTIONS,
} from "./BankCardVisual";
import { MonthlyExpensesHistoryView } from "./MonthlyExpensesHistoryView";
import {
  computeGoalMonthlyPace,
  computeMonthlySummary,
  computeSavingsGoalsPlan,
  formatEur,
  formatShortDate,
  getLocalIsoDate,
  isDailyLivingExpense,
  round2,
  TAX_CATEGORIES,
} from "@/lib/budget";
import {
  SMART_CATEGORIES,
  getCategoryMeta,
} from "@/lib/smart-categories";
import {
  formatIbanLive,
  validateCardLast4Input,
  validateIbanInput,
} from "@/lib/iban";
import {
  parseBankStatementCsv,
  type ParsedStatementItem,
  type ParsedStatementResult,
} from "@/lib/bank-statement-parser";
import { parseAmount, reportInvalidAmount } from "@/lib/parse-amount";
import type {
  Account,
  AccountRole,
  BootstrapPayload,
  CardNetwork,
  CardTier,
  SavingsGoal,
  Transaction,
  TransactionKind,
} from "@/lib/types";

export interface CsvImportResultMeta {
  type?: "csv_imported";
  importedCount?: number;
  skippedDuplicates?: number;
}

interface AccountsAndExpensesTabProps {
  data: BootstrapPayload;
  initialSubView?: "accounts" | "history";
  onSubViewChange?: (sub: "accounts" | "history") => void;
  onOpenQuickExpense: () => void;
  onOpenQuickExpenseWithPreset?: (preset: QuickExpensePreset) => void;
  onCreateAccount: (payload: {
    name: string;
    role: AccountRole;
    institution: string;
    balance: number;
    color: string;
    card_network: CardNetwork;
    card_tier: CardTier;
    iban: string;
    card_last4: string;
  }) => Promise<boolean>;
  onUpdateAccount: (payload: {
    id: string;
    name?: string;
    institution?: string;
    balance?: number;
    role?: AccountRole;
    color?: string;
    card_network?: CardNetwork;
    card_tier?: CardTier;
    iban?: string;
    card_last4?: string;
  }) => Promise<boolean>;
  onDeleteAccount: (id: string) => Promise<void>;
  onUpdateTransaction: (payload: {
    id: string;
    title: string;
    amount: number;
    kind: TransactionKind;
    account_id: string | null;
    to_account_id: string | null;
    category: string;
    tax_category: string | null;
    occurred_on: string;
    notes: string;
  }) => Promise<boolean>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onBulkImportCsv: (
    accountId: string | null,
    items: {
      title: string;
      amount: number;
      kind: "income" | "expense";
      occurred_on: string;
      category: string;
    }[],
    options?: {
      updateBalance?: boolean;
      source?: "csv" | "pdf";
    }
  ) => Promise<CsvImportResultMeta | null>;
  onSaveGoal: (payload: {
    id?: string;
    title: string;
    target_amount: number;
    current_amount: number;
    target_date: string | null;
    icon: string;
    color: string;
    notes: string;
  }) => Promise<boolean>;
  onContributeGoal: (id: string, delta: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const CSV_RULES_STORAGE_KEY = "ankora_csv_merchant_rules_v1";

function normalizeMerchantKey(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b\d+\b/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 3)
    .join(" ");
}

function loadLocalCsvRules(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CSV_RULES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalCsvRule(label: string, category: string): void {
  if (typeof window === "undefined") return;
  const key = normalizeMerchantKey(label);
  if (key.length < 2) return;
  try {
    const rules = loadLocalCsvRules();
    rules[key] = category;
    window.localStorage.setItem(CSV_RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage restrictions
  }
}

function findLearnedCsvCategory(label: string, rules: Record<string, string>): string | null {
  const key = normalizeMerchantKey(label);
  if (!key) return null;
  if (rules[key]) return rules[key];
  for (const [ruleKey, cat] of Object.entries(rules)) {
    if (ruleKey.length >= 3 && key.includes(ruleKey)) return cat;
  }
  return null;
}

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Compte principal",
  savings: "Compte épargne",
  daily: "Vie courante",
  cash: "Portefeuille espèces",
  other: "Autre compte",
};

const GOAL_COLORS = ["#5eead4", "#7aa2f7", "#d4a853", "#a78bfa", "#e07a7a"];

export function AccountsAndExpensesTab({
  data,
  initialSubView = "accounts",
  onSubViewChange,
  onOpenQuickExpense,
  onOpenQuickExpenseWithPreset,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
  onUpdateTransaction,
  onDeleteTransaction,
  onBulkImportCsv,
  onSaveGoal,
  onContributeGoal,
  onDeleteGoal,
}: AccountsAndExpensesTabProps) {
  const [subView, setSubView] = useState<"accounts" | "history">(initialSubView);

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [csvSheetOpen, setCsvSheetOpen] = useState(false);

  // Formulaire compte
  const [accName, setAccName] = useState("");
  const [accRole, setAccRole] = useState<AccountRole>("other");
  const [accInstitution, setAccInstitution] = useState("");
  const [accBalanceStr, setAccBalanceStr] = useState("0");
  const [accColor, setAccColor] = useState("#14b8a6");
  const [accCardNetwork, setAccCardNetwork] = useState<CardNetwork>("bancontact");
  const [accCardTier, setAccCardTier] = useState<CardTier>("classic");
  const [accIban, setAccIban] = useState("");
  const [accLast4, setAccLast4] = useState("");
  const [accFormError, setAccFormError] = useState<string | null>(null);
  const [savingAcc, setSavingAcc] = useState(false);
  const [creatingCashWallet, setCreatingCashWallet] = useState(false);
  const cashAccount = useMemo(
    () => data.accounts.find((a) => a.role === "cash") ?? null,
    [data.accounts]
  );
  const mainAccount = useMemo(
    () => data.accounts.find((a) => a.role === "main") ?? data.accounts[0] ?? null,
    [data.accounts]
  );

  const handleQuickCreateCashWallet = async () => {
    setCreatingCashWallet(true);
    try {
      await onCreateAccount({
        name: "Portefeuille Espèces",
        role: "cash",
        institution: "Espèces",
        balance: 0,
        color: "#0f766e",
        card_network: "bancontact",
        card_tier: "classic",
        iban: "",
        card_last4: "",
      });
    } finally {
      setCreatingCashWallet(false);
    }
  };

  // Édition d'une opération existante
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txTitle, setTxTitle] = useState("");
  const [txAmountStr, setTxAmountStr] = useState("");
  const [txKind, setTxKind] = useState<TransactionKind>("expense");
  const [txAccountId, setTxAccountId] = useState<string>("");
  const [txToAccountId, setTxToAccountId] = useState<string>("");
  const [txCategory, setTxCategory] = useState("Vie courante");
  const [txTaxCategory, setTxTaxCategory] = useState("");
  const [txDate, setTxDate] = useState("");
  const [txNotes, setTxNotes] = useState("");
  const [savingTx, setSavingTx] = useState(false);

  // Projets d'épargne (Cagnottes / Goals)
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTargetStr, setGoalTargetStr] = useState("1000");
  const [goalCurrentStr, setGoalCurrentStr] = useState("0");
  const [goalDate, setGoalDate] = useState("");
  const [goalIcon, setGoalIcon] = useState("target");
  const [goalColor, setGoalColor] = useState("#5eead4");
  const [goalNotes, setGoalNotes] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);

  // Import relevé bancaire (CSV & PDF)
  const [csvAccountId, setCsvAccountId] = useState<string>(data.accounts[0]?.id ?? "");
  const [csvPreview, setCsvPreview] = useState<ParsedStatementItem[]>([]);
  const [csvSource, setCsvSource] = useState<"csv" | "pdf">("csv");
  const [csvDetectedBank, setCsvDetectedBank] = useState<string | null>(null);
  const [csvUpdateBalance, setCsvUpdateBalance] = useState<boolean>(true);
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [parsingStatement, setParsingStatement] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);

  // Resynchroniser csvAccountId si un compte a été supprimé
  useEffect(() => {
    if (!data.accounts.some((a) => a.id === csvAccountId)) {
      setCsvAccountId(data.accounts[0]?.id ?? "");
    }
  }, [data.accounts, csvAccountId]);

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

  // 3 dernières dépenses courantes pour l'aperçu rapide sur Comptes & Projets
  const recentDailyExpenses = useMemo(
    () =>
      data.transactions
        .filter((tx) => isDailyLivingExpense(tx, data.recurringItems, data.commitments))
        .slice(0, 3),
    [data.transactions, data.recurringItems, data.commitments]
  );

  const goals = useMemo(() => data.savingsGoals ?? [], [data.savingsGoals]);
  const totalAllocatedGoals = useMemo(
    () => round2(goals.reduce((s, g) => s + g.current_amount, 0)),
    [goals]
  );
  const goalsPlan = useMemo(() => computeSavingsGoalsPlan(goals), [goals]);

  const openNewAccount = () => {
    setEditingAccount(null);
    setConfirmDeleteAccount(false);
    setAccName("");
    setAccRole("other");
    setAccInstitution("");
    setAccBalanceStr("0");
    setAccColor("#14b8a6");
    setAccCardNetwork("visa");
    setAccCardTier("classic");
    setAccIban("");
    setAccLast4("");
    setAccFormError(null);
    setAccountSheetOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setConfirmDeleteAccount(false);
    setAccName(acc.name);
    setAccRole(acc.role);
    setAccInstitution(acc.institution);
    setAccBalanceStr(String(acc.balance));
    setAccColor(acc.color);
    setAccCardNetwork(acc.card_network ?? (acc.role === "savings" ? "savings" : "bancontact"));
    setAccCardTier(acc.card_tier ?? "classic");
    setAccIban(formatIbanLive(acc.iban ?? ""));
    setAccLast4(acc.card_last4 ?? "");
    setAccFormError(null);
    setAccountSheetOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setTxTitle(tx.title);
    setTxAmountStr(String(tx.amount));
    setTxKind(tx.kind);
    setTxAccountId(tx.account_id ?? data.accounts[0]?.id ?? "");
    setTxToAccountId(tx.to_account_id ?? data.accounts[1]?.id ?? "");
    setTxCategory(tx.category || "Vie courante");
    setTxTaxCategory(tx.tax_category ?? "");
    setTxDate(tx.occurred_on || getLocalIsoDate());
    setTxNotes(tx.notes || "");
  };

  const handleSaveTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const amount = parseAmount(txAmountStr);
    if (!txTitle.trim()) return;
    if (!(amount > 0)) return reportInvalidAmount(e.currentTarget as HTMLFormElement, txAmountStr);
    setSavingTx(true);
    try {
      const saved = await onUpdateTransaction({
        id: editingTx.id,
        title: txTitle.trim(),
        amount,
        kind: txKind,
        account_id: txAccountId || null,
        to_account_id: txKind === "transfer" ? txToAccountId || null : null,
        category: txCategory.trim() || "Vie courante",
        tax_category: txTaxCategory || null,
        occurred_on: txDate || getLocalIsoDate(),
        notes: txNotes.trim(),
      });
      if (saved) setEditingTx(null);
    } finally {
      setSavingTx(false);
    }
  };

  const openNewGoal = () => {
    setEditingGoal(null);
    setConfirmDeleteGoal(false);
    setGoalTitle("");
    setGoalTargetStr("1000");
    setGoalCurrentStr("0");
    setGoalDate("");
    setGoalIcon("target");
    setGoalColor("#5eead4");
    setGoalNotes("");
    setGoalSheetOpen(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setConfirmDeleteGoal(false);
    setGoalTitle(g.title);
    setGoalTargetStr(String(g.target_amount));
    setGoalCurrentStr(String(g.current_amount));
    setGoalDate(g.target_date ?? "");
    setGoalIcon(g.icon || "target");
    setGoalColor(g.color || "#5eead4");
    setGoalNotes(g.notes || "");
    setGoalSheetOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseAmount(goalTargetStr);
    const current = goalCurrentStr.trim() ? parseAmount(goalCurrentStr) : 0;
    if (!goalTitle.trim()) return;
    const form = e.currentTarget as HTMLFormElement;
    if (!(target > 0)) return reportInvalidAmount(form, goalTargetStr);
    if (!Number.isFinite(current)) return reportInvalidAmount(form, goalCurrentStr);
    setSavingGoal(true);
    try {
      const saved = await onSaveGoal({
        id: editingGoal?.id,
        title: goalTitle.trim(),
        target_amount: target,
        current_amount: Math.max(0, current),
        target_date: goalDate || null,
        icon: goalIcon,
        color: goalColor,
        notes: goalNotes.trim(),
      });
      if (saved) setGoalSheetOpen(false);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccFormError(null);
    const balance = parseAmount(accBalanceStr);
    if (!accName.trim()) return;
    if (!Number.isFinite(balance)) {
      return reportInvalidAmount(e.currentTarget as HTMLFormElement, accBalanceStr);
    }

    const ibanCheck = validateIbanInput(accIban);
    if (!ibanCheck.valid) {
      setAccFormError(ibanCheck.error);
      return;
    }
    const last4Check = validateCardLast4Input(accLast4);
    if (!last4Check.valid) {
      setAccFormError(last4Check.error);
      return;
    }

    const cleanIban = accIban.replace(/\s+/g, "").toUpperCase();
    const cleanLast4 = accLast4.replace(/\D/g, "").slice(-4);
    setSavingAcc(true);
    try {
      let saved = false;
      if (editingAccount) {
        saved = await onUpdateAccount({
          id: editingAccount.id,
          name: accName.trim(),
          role: accRole,
          institution: accInstitution.trim(),
          balance,
          color: accColor,
          card_network: accCardNetwork,
          card_tier: accCardTier,
          iban: cleanIban,
          card_last4: cleanLast4,
        });
      } else {
        saved = await onCreateAccount({
          name: accName.trim(),
          role: accRole,
          institution: accInstitution.trim(),
          balance,
          color: accColor,
          card_network: accCardNetwork,
          card_tier: accCardTier,
          iban: cleanIban,
          card_last4: cleanLast4,
        });
      }
      if (saved) setAccountSheetOpen(false);
    } finally {
      setSavingAcc(false);
    }
  };

  const handleStatementFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Permettre de re-sélectionner le même fichier si besoin
    e.target.value = "";
    if (!file) return;
    setCsvFeedback(null);
    setCsvError(null);
    setCsvDetectedBank(null);
    setCsvPreview([]);

    const lowerName = (file.name || "").toLowerCase();
    const isPdf = lowerName.endsWith(".pdf") || file.type === "application/pdf";
    const isCsv = lowerName.endsWith(".csv") || file.type === "text/csv" || file.type === "application/vnd.ms-excel";

    if (!isPdf && !isCsv) {
      setCsvError("Format non pris en charge. Choisis un relevé bancaire .CSV ou .PDF.");
      return;
    }

    const localRules = loadLocalCsvRules();
    setParsingStatement(true);

    try {
      if (isPdf) {
        if (file.size === 0 || file.size > 8 * 1024 * 1024) {
          setCsvError("Le fichier PDF doit faire entre 1 octet et 8 Mo.");
          return;
        }
        const formData = new FormData();
        formData.append("file", file);
        const res = await fetch("/api/bank-statement/parse-pdf", {
          method: "POST",
          body: formData,
        });
        const payload = (await res.json().catch(() => null)) as
          | { error?: string; totalPages?: number; parsed?: ParsedStatementResult }
          | null;

        if (!res.ok || !payload?.parsed) {
          setCsvError(payload?.error || "Impossible d'analyser ce relevé PDF.");
          return;
        }

        // Enrichir avec les règles commerçants apprises localement dans le navigateur
        let learnedMatches = 0;
        const enriched = payload.parsed.items.map((item) => {
          if (item.kind === "expense") {
            const learnedCat = findLearnedCsvCategory(item.title, localRules);
            if (learnedCat) {
              learnedMatches += 1;
              return { ...item, category: learnedCat, learned: true };
            }
          }
          return item;
        });

        setCsvSource("pdf");
        setCsvDetectedBank(payload.parsed.bankDetected);
        setCsvPreview(enriched);

        if (enriched.length === 0) {
          setCsvError(
            payload.parsed.warnings[0] ||
              "Aucune opération bancaire détectée dans ce PDF. Vérifie qu'il ne s'agit pas d'un scan image."
          );
        } else {
          const bankLabel = payload.parsed.bankDetected ? `${payload.parsed.bankDetected} · ` : "";
          const pagesLabel = payload.totalPages ? `${payload.totalPages} page${payload.totalPages > 1 ? "s" : ""}` : "PDF";
          const learnedNote =
            learnedMatches > 0 ? ` · ${learnedMatches} pré-catégorisée${learnedMatches > 1 ? "s" : ""}` : "";
          setCsvFeedback(`Relevé PDF analysé (${bankLabel}${pagesLabel})${learnedNote}.`);
        }
        return;
      }

      // Import CSV local (UTF-8 avec repli Windows-1252 pour les exports Belfius / Crédit Agricole)
      if (file.size === 0 || file.size > 5 * 1024 * 1024) {
        setCsvError("Le fichier CSV doit faire entre 1 octet et 5 Mo.");
        return;
      }

      const buf = await file.arrayBuffer();
      let text = new TextDecoder("utf-8").decode(buf);
      if (text.includes("\uFFFD")) {
        text = new TextDecoder("windows-1252").decode(buf);
      }

      const result = parseBankStatementCsv(text, {
        fallbackDate: getLocalIsoDate(),
        lookupLearnedCategory: (label) => findLearnedCsvCategory(label, localRules),
      });

      setCsvSource("csv");
      setCsvDetectedBank(result.bankDetected);
      setCsvPreview(result.items);

      if (result.items.length === 0) {
        setCsvError(
          result.warnings[0] || "Aucune opération valide détectée. Vérifie le format de ton relevé CSV."
        );
      } else {
        const bankLabel = result.bankDetected ? `${result.bankDetected} · ` : "";
        const learnedNote =
          result.learnedMatches > 0
            ? ` · ${result.learnedMatches} pré-catégorisée${result.learnedMatches > 1 ? "s" : ""}`
            : "";
        setCsvFeedback(`Relevé CSV analysé (${bankLabel}${result.items.length} lignes)${learnedNote}.`);
      }
    } catch {
      setCsvError("Erreur lors de la lecture du fichier. Réessaie avec l'extrait officiel de ta banque.");
    } finally {
      setParsingStatement(false);
    }
  };

  const confirmCsvImport = async () => {
    if (csvPreview.length === 0) return;
    setImportingCsv(true);
    setCsvError(null);
    try {
      const meta = await onBulkImportCsv(csvAccountId || null, csvPreview, {
        updateBalance: csvUpdateBalance,
        source: csvSource,
      });
      setCsvPreview([]);
      if (meta && (meta.importedCount !== undefined || meta.skippedDuplicates !== undefined)) {
        const imp = meta.importedCount ?? 0;
        const dup = meta.skippedDuplicates ?? 0;
        setCsvFeedback(
          dup > 0
            ? `${imp} opération${imp > 1 ? "s" : ""} importée${imp > 1 ? "s" : ""} · ${dup} doublon${dup > 1 ? "s" : ""} ignoré${dup > 1 ? "s" : ""} automatiquement.`
            : `${imp} opération${imp > 1 ? "s" : ""} importée${imp > 1 ? "s" : ""} avec succès.`
        );
      } else {
        setCsvSheetOpen(false);
      }
    } finally {
      setImportingCsv(false);
    }
  };

  const savingsTotal = Math.max(1, summary.savingsAccountBalance);
  const provPct = Math.min(100, Math.round((summary.totalProvisionedReserve / savingsTotal) * 100));

  return (
    <div className="space-y-4 pb-6">
      {/* Apple Segmented Control : Comptes & Projets / Dépenses par mois */}
      <div className="apple-segmented grid grid-cols-2 text-[12.5px] font-semibold sm:text-[13px]">
        <button
          type="button"
          onClick={() => {
            setSubView("accounts");
            onSubViewChange?.("accounts");
          }}
          className={`rounded-[12px] py-2 transition ${
            subView === "accounts" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Comptes & Projets
        </button>
        <button
          type="button"
          onClick={() => {
            setSubView("history");
            onSubViewChange?.("history");
          }}
          className={`rounded-[12px] py-2 transition ${
            subView === "history" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Dépenses par mois
        </button>
      </div>

      {subView === "history" ? (
        <MonthlyExpensesHistoryView
          data={data}
          onOpenQuickExpense={onOpenQuickExpense}
          onEditTransaction={openEditTx}
          onDeleteTransaction={onDeleteTransaction}
        />
      ) : (
        <>
          {/* En-tête Patrimoine total + 2 boutons parfaitement symétriques (50/50, même hauteur) */}
      <section className="apple-card space-y-3.5 p-4 sm:p-5">
        <div className="flex items-baseline justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Patrimoine total
            </p>
            <p className="display-figure mt-0.5 text-[30px] font-bold leading-tight">
              {formatEur(summary.totalNetWorth)}
            </p>
          </div>
          <span className="rounded-full bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
            {data.accounts.length} compte{data.accounts.length > 1 ? "s" : ""}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCsvFeedback(null);
              setCsvError(null);
              setCsvSheetOpen(true);
            }}
            className="flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap max-[359px]:gap-1 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 text-[13px] max-[359px]:px-1.5 max-[359px]:text-[11.5px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
          >
            <Upload className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
            <span>Import CSV / PDF</span>
          </button>
          <button
            type="button"
            onClick={openNewAccount}
            className="apple-btn-primary flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap max-[359px]:gap-1 rounded-[14px] px-3 text-[13px] max-[359px]:px-1.5 max-[359px]:text-[11.5px] font-semibold"
          >
            <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" />
            <span>Nouveau compte</span>
          </button>
        </div>
      </section>

      {/* Cartes Multi-Comptes au format authentique Carte de Crédit (ISO 7810 — ratio 1.586:1) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {data.accounts.map((acc) => (
          <BankCardVisual
            key={acc.id}
            name={acc.name}
            role={acc.role}
            institution={acc.institution}
            balance={acc.balance}
            color={acc.color}
            cardNetwork={acc.card_network ?? (acc.role === "savings" ? "savings" : "bancontact")}
            cardTier={acc.card_tier ?? "classic"}
            iban={acc.iban}
            cardLast4={acc.card_last4}
            savingsPocket={
              acc.role === "savings"
                ? {
                    provPct,
                    provisioned: summary.totalProvisionedReserve,
                    free: summary.savingsFreePocket,
                  }
                : undefined
            }
            onEdit={() => openEditAccount(acc)}
            onQuickCashExpense={
              acc.role === "cash" && onOpenQuickExpenseWithPreset
                ? () =>
                    onOpenQuickExpenseWithPreset({
                      kind: "expense",
                      accountId: acc.id,
                      title: "",
                    })
                : undefined
            }
            onQuickCashWithdraw={
              acc.role === "cash" && onOpenQuickExpenseWithPreset && mainAccount
                ? () =>
                    onOpenQuickExpenseWithPreset({
                      kind: "transfer",
                      accountId: mainAccount.id,
                      toAccountId: acc.id,
                      title: "Retrait Point CASH (Batopin)",
                      category: "Retrait espèces",
                    })
                : undefined
            }
          />
        ))}
      </div>

      {/* Activation 1-clic du Portefeuille Espèces si non encore activé */}
      {!cashAccount && (
        <section className="apple-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Banknote className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Suivre tes retraits &amp; dépenses en espèces
              </h3>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                Active un <strong>Portefeuille Espèces</strong> : tes retraits DAB deviennent des
                transferts vers ton portefeuille, puis tu notes chaque achat payé en billets sans
                jamais compter deux fois.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={creatingCashWallet}
            onClick={() => void handleQuickCreateCashWallet()}
            className="apple-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-[12.5px] font-semibold disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
            {creatingCashWallet ? "Création..." : "Activer Espèces"}
          </button>
        </section>
      )}

      {/* Projets d'épargne / Cagnottes (Goals) */}
      <section className="apple-card p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[11px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Target className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight">Projets d&apos;épargne</h3>
              <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                {formatEur(totalAllocatedGoals)} alloués sur {formatEur(Math.max(0, summary.savingsFreePocket))}{" "}
                d&apos;épargne libre
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={openNewGoal}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--brand-strong)]" /> Projet
          </button>
        </div>

        {goals.length > 0 && goalsPlan.totalMonthlyNeeded > 0 && (
          <div className="mb-3.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 px-3.5 py-2.5 text-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-secondary)]">
                Effort mensuel pour tenir tes dates cibles :
              </span>
              <strong
                className={`tabular-nums ${
                  goalsPlan.totalMonthlyNeeded <= summary.recommendedFreeSavings
                    ? "text-[var(--green)]"
                    : "text-[var(--gold)]"
                }`}
              >
                {formatEur(goalsPlan.totalMonthlyNeeded)} / mois
              </strong>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              {goalsPlan.totalMonthlyNeeded <= summary.recommendedFreeSavings
                ? `Couvert par ton épargne libre recommandée (${formatEur(summary.recommendedFreeSavings)}/mois).`
                : `Ton épargne libre recommandée est de ${formatEur(summary.recommendedFreeSavings)}/mois (plancher vie courante protégé). Écart de ${formatEur(round2(goalsPlan.totalMonthlyNeeded - summary.recommendedFreeSavings))}/mois : ajuste une date cible ou priorise un projet.`}
            </p>
          </div>
        )}

        {goals.length === 0 ? (
          <p className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/50 px-4 py-5 text-center text-[12.5px] text-[var(--text-muted)]">
            Crée une cagnotte (Fonds d&apos;urgence, Vacances, Auto…) pour donner un but clair à ton épargne libre.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {goals.map((g) => {
              const pct = g.target_amount > 0 ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100)) : 0;
              const pace = computeGoalMonthlyPace(g);
              const remaining = pace.remaining;
              const isLight = data.settings.theme === "light";
              const rawHex = (g.color || "#5eead4").toLowerCase();
              const displayGoalColor = !isLight
                ? rawHex
                : rawHex === "#5eead4"
                  ? "#047857"
                  : rawHex === "#7aa2f7"
                    ? "#1d4ed8"
                    : rawHex === "#d4a853"
                      ? "#b45309"
                      : rawHex === "#e07a7a"
                        ? "#b91c1c"
                        : rawHex === "#a78bfa"
                          ? "#6d28d9"
                          : rawHex;
              return (
                <div
                  key={g.id}
                  className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[18px]">
                        <GoalIcon icon={g.icon} className="h-4.5 w-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold">{g.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {remaining <= 0
                            ? "Objectif atteint !"
                            : `Reste ${formatEur(remaining)}${g.target_date ? ` · ${formatShortDate(g.target_date)}` : ""}`}
                        </p>
                        {pace.monthlyNeeded !== null && pace.monthlyNeeded > 0 && (
                          <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-[var(--brand-strong)]">
                            Objectif : {formatEur(pace.monthlyNeeded)} / mois ({pace.monthsLeft} mois)
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditGoal(g)}
                      aria-label={`Modifier ${g.title}`}
                      className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between text-[12px] tabular-nums">
                    <strong style={{ color: displayGoalColor }}>{formatEur(g.current_amount)}</strong>
                    <span className="text-[var(--text-muted)]">
                      {pct} % · cible {formatEur(g.target_amount)}
                    </span>
                  </div>

                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control-strong)]">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: displayGoalColor, opacity: 0.9 }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => onContributeGoal(g.id, 50)}
                      className="flex-1 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1.5 text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
                    >
                      +50 €
                    </button>
                    <button
                      type="button"
                      onClick={() => onContributeGoal(g.id, 100)}
                      className="flex-1 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] py-1.5 text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-95"
                    >
                      +100 €
                    </button>
                    <button
                      type="button"
                      disabled={g.current_amount <= 0}
                      onClick={() => onContributeGoal(g.id, -50)}
                      className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 text-[var(--text-muted)] transition hover:text-[var(--text-primary)] active:scale-95 disabled:opacity-40"
                    >
                      −50 €
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Aperçu rapide des 3 dernières dépenses courantes + accès direct Dépenses par mois */}
      <section className="apple-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold tracking-tight">Dernières dépenses courantes</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Hors factures fixes, mensualités SPF et virements internes
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
                  setSubView("history");
                  onSubViewChange?.("history");
                }}
            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[var(--brand-strong)]"
          >
            Dépenses par mois <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentDailyExpenses.length === 0 ? (
          <p className="py-4 text-center text-[12.5px] text-[var(--text-muted)]">
            Aucune dépense de vie courante encodée récemment.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5">
            {recentDailyExpenses.map((tx) => {
              const cat = getCategoryMeta(tx.category);
              const acc = data.accounts.find((a) => a.id === tx.account_id);
              return (
                <div key={tx.id} className="flex items-center gap-3 py-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px]"
                    style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                  >
                    <CategoryIcon category={tx.category} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-semibold">{tx.title}</p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {acc?.name ?? "Compte"} · {formatShortDate(tx.occurred_on)} · {tx.category}
                    </p>
                  </div>
                  <span className="shrink-0 text-[14px] font-bold tabular-nums">
                    −{formatEur(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
        </>
      )}

      {/* BottomSheet Modifier une opération */}
      <BottomSheet
        open={Boolean(editingTx)}
        onClose={() => setEditingTx(null)}
        title="Modifier l'opération"
        subtitle="Les soldes des comptes sont recalculés automatiquement"
      >
        <form onSubmit={handleSaveTx} className="space-y-4">
          <div className="apple-segmented grid grid-cols-3 text-[12px] font-semibold">
            {(
              [
                { id: "expense", label: "Dépense" },
                { id: "income", label: "Rentrée" },
                { id: "transfer", label: "Virement" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTxKind(opt.id)}
                className={`rounded-[11px] py-1.5 transition ${
                  txKind === opt.id ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Montant (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={txAmountStr}
                onChange={(e) => setTxAmountStr(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[15px] font-bold tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Date</label>
              <AppleDatePicker value={txDate} onChange={setTxDate} />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Libellé</label>
            <input
              type="text"
              required
              value={txTitle}
              onChange={(e) => setTxTitle(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              {txKind === "transfer" ? "Compte source" : "Compte"}
            </label>
            <AppleSelect
              value={txAccountId}
              onChange={setTxAccountId}
              options={data.accounts.map((a) => ({
                value: a.id,
                label: a.name,
                hint: a.institution || ROLE_LABELS[a.role],
              }))}
            />
          </div>

          {txKind === "transfer" && (
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Compte destination
              </label>
              <AppleSelect
                value={txToAccountId}
                onChange={setTxToAccountId}
                options={data.accounts.map((a) => ({
                  value: a.id,
                  label: a.name,
                  hint: a.institution || ROLE_LABELS[a.role],
                }))}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Catégorie
              </label>
              <AppleSelect
                value={txCategory}
                onChange={setTxCategory}
                options={[
                  ...SMART_CATEGORIES.map((c) => ({ value: c.id, label: c.id })),
                  { value: "Revenus", label: "Revenus" },
                  { value: "Virement interne", label: "Virement interne" },
                  { value: "Provisions & Épargne", label: "Provisions & Épargne" },
                ]}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Étiquette fiscale
              </label>
              <AppleSelect
                value={txTaxCategory}
                onChange={setTxTaxCategory}
                options={[
                  { value: "", label: "Aucune" },
                  ...TAX_CATEGORIES.map((t) => ({ value: t.code, label: t.shortLabel })),
                ]}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Note</label>
            <input
              type="text"
              value={txNotes}
              onChange={(e) => setTxNotes(e.target.value)}
              placeholder="Note optionnelle..."
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingTx}
            className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
          >
            {savingTx ? "Enregistrement..." : "Enregistrer les modifications"}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet Projet d'épargne (Cagnotte / Goal) */}
      <BottomSheet
        open={goalSheetOpen}
        onClose={() => setGoalSheetOpen(false)}
        title={editingGoal ? "Modifier le projet" : "Nouveau projet d'épargne"}
        subtitle="Donne un objectif concret à ton épargne libre"
      >
        <form onSubmit={handleSaveGoal} className="space-y-4">
          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Nom du projet
            </label>
            <input
              type="text"
              required
              placeholder="Ex. Fonds d'urgence, Vacances d'été, Nouvelle voiture..."
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Objectif (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={goalTargetStr}
                onChange={(e) => setGoalTargetStr(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[15px] font-bold tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Déjà mis de côté (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={goalCurrentStr}
                onChange={(e) => setGoalCurrentStr(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[15px] font-bold tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Date cible (optionnelle)
            </label>
            <AppleDatePicker value={goalDate} onChange={setGoalDate} />
          </div>

          <div className="space-y-1.5">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Icône & couleur
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GOAL_ICON_OPTIONS.map((ic) => (
                <button
                  key={ic.id}
                  type="button"
                  title={ic.label}
                  onClick={() => setGoalIcon(ic.id)}
                  className={`flex h-9 w-9 items-center justify-center rounded-[11px] border transition ${
                    goalIcon === ic.id
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                  }`}
                >
                  <GoalIcon icon={ic.id} className="h-4 w-4" />
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              {GOAL_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setGoalColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`h-7 w-7 rounded-full border-2 transition ${
                    goalColor === hex ? "scale-110 border-white" : "border-transparent opacity-70"
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Note</label>
            <input
              type="text"
              placeholder="Note optionnelle..."
              value={goalNotes}
              onChange={(e) => setGoalNotes(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div className="flex gap-2 pt-1">
            {editingGoal && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirmDeleteGoal) {
                    setConfirmDeleteGoal(true);
                    setTimeout(() => setConfirmDeleteGoal(false), 4000);
                    return;
                  }
                  await onDeleteGoal(editingGoal.id);
                  setGoalSheetOpen(false);
                }}
                className="rounded-[15px] border border-[var(--red)]/25 bg-[var(--red-soft)] px-4 py-3 text-[13.5px] font-semibold text-[var(--red)]"
              >
                {confirmDeleteGoal ? "Confirmer ?" : "Supprimer"}
              </button>
            )}
            <button
              type="submit"
              disabled={savingGoal}
              className="apple-btn-primary flex-1 rounded-[15px] py-3 text-[14.5px] font-semibold"
            >
              {savingGoal ? "Enregistrement..." : "Enregistrer le projet"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet Compte — harmonisé Apple Liquid Glass */}
      <BottomSheet
        open={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        title={editingAccount ? "Modifier le compte" : "Ajouter un compte"}
        subtitle="Belfius, Revolut, épargne ou compte secondaire"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          <div className="mx-auto max-w-[330px]">
            <BankCardVisual
              name={accName || "Nouveau compte"}
              role={accRole}
              institution={accInstitution}
              balance={parseAmount(accBalanceStr) || 0}
              color={accColor}
              cardNetwork={accCardNetwork}
              cardTier={accCardTier}
              iban={accIban}
              cardLast4={accLast4}
              compact
            />
          </div>

          <div className="apple-hero p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Solde actuel du compte
            </p>
            <div className="mt-1 flex items-center justify-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                required
                value={accBalanceStr}
                onChange={(e) => setAccBalanceStr(e.target.value)}
                className="display-figure w-44 bg-transparent text-center text-[36px] font-bold text-[var(--text-primary)] focus:outline-none"
              />
              <span className="text-[22px] font-semibold text-[var(--text-muted)]">€</span>
            </div>
          </div>

          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Nom du compte
              </label>
              <input
                type="text"
                required
                placeholder="Ex. Belfius Principal, Revolut..."
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Rôle</label>
              <AppleSelect
                value={accRole}
                onChange={(v) => setAccRole(v as AccountRole)}
                options={[
                  { value: "main", label: "Compte principal", hint: "Rentrées et paiement des factures" },
                  { value: "savings", label: "Compte épargne (lissage)", hint: "Double poche provisions + épargne libre" },
                  { value: "daily", label: "Vie courante (compte quotidien)", hint: "Reste à vivre mensuel" },
                  { value: "cash", label: "Portefeuille espèces (argent liquide)", hint: "Retraits DAB & achats en billets sans double comptage" },
                  { value: "other", label: "Autre compte", hint: "Compte secondaire ou projets" },
                ]}
              />
            </div>

            {accRole !== "cash" && (
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Banque</label>
                <input
                  type="text"
                  placeholder="Belfius, Revolut..."
                  value={accInstitution}
                  onChange={(e) => setAccInstitution(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                />
              </div>
            )}
          </div>

          {accRole !== "cash" && (
            <>
              <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Type de carte / réseau
              </label>
              <AppleSelect
                value={accCardNetwork}
                onChange={(v) => setAccCardNetwork(v as CardNetwork)}
                options={CARD_NETWORK_OPTIONS}
              />
            </div>

            <div className="space-y-2">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Finition de la carte
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {CARD_TIER_OPTIONS.map((tier) => {
                  const selected = accCardTier === tier.value;
                  return (
                    <button
                      key={tier.value}
                      type="button"
                      onClick={() => setAccCardTier(tier.value)}
                      className={`flex flex-col items-center gap-1 rounded-[12px] border p-1.5 text-center transition active:scale-95 ${
                        selected
                          ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                      }`}
                    >
                      <span
                        className="h-5 w-full rounded-[6px] border border-white/25 shadow-inner"
                        style={{
                          background:
                            tier.value === "classic"
                              ? `linear-gradient(135deg, ${accColor}, #0f172a)`
                              : tier.swatch,
                        }}
                      />
                      <span className="text-[9px] font-semibold leading-tight text-[var(--text-primary)]">
                        {tier.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="apple-card space-y-4 p-4">
            <div className="flex items-start gap-2.5 rounded-[12px] border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-3 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              <span>
                L&apos;IBAN reste masqué sur la carte (bouton œil + copie 1 tap, re-masquage auto 15 s).
                Ne saisis jamais les 16 chiffres ni le CVV d&apos;une carte bancaire.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                Numéro de compte IBAN (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex. BE68 5390 0754 7034"
                value={accIban}
                onChange={(e) => {
                  setAccIban(formatIbanLive(e.target.value));
                  setAccFormError(null);
                }}
                className="apple-input block w-full px-3.5 py-2.5 font-mono text-[14px] tracking-wide uppercase"
              />
              {accIban.trim().length >= 4 && !validateIbanInput(accIban).valid && (
                <p
                  role="alert"
                  className="rounded-[10px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[11.5px] font-medium text-[var(--red)]"
                >
                  {validateIbanInput(accIban).error}
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3.5">
              <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                4 derniers chiffres de la carte (optionnel)
              </label>
              <div className="flex items-center gap-2.5">
                <div className="flex h-[42px] items-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 px-3 font-mono text-[13px] tracking-[0.18em] text-[var(--text-muted)] select-none">
                  •••• •••• ••••
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="4821"
                  value={accLast4}
                  onChange={(e) => {
                    setAccLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                    setAccFormError(null);
                  }}
                  className="apple-input h-[42px] w-28 px-3 text-center font-mono text-[15px] font-semibold tracking-[0.2em]"
                />
              </div>
              {accLast4.length > 0 && accLast4.length < 4 && (
                <p
                  role="alert"
                  className="rounded-[10px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-3 py-1.5 text-[11.5px] font-medium text-[var(--gold)]"
                >
                  Saisis exactement 4 chiffres (jamais le code CVV à 3 chiffres au dos).
                </p>
              )}
              <p className="text-[11px] text-[var(--text-muted)]">
                Uniquement les 4 derniers chiffres en face avant de la carte (jamais le code CVV à 3 chiffres au dos).
              </p>
            </div>
          </div>
            </>
          )}

          {accFormError && (
            <p
              role="alert"
              className="rounded-[12px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-semibold text-[var(--red)]"
            >
              {accFormError}
            </p>
          )}

          <BankColorPicker
            color={accColor}
            onChangeColor={setAccColor}
            detectedBank={detectBankPreset(`${accInstitution} ${accName}`)}
            onSelectBankPreset={(bank) => {
              if (!accInstitution.trim()) setAccInstitution(bank.name);
            }}
          />

          <div className="flex gap-2 pt-1">
            {editingAccount && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirmDeleteAccount) {
                    setConfirmDeleteAccount(true);
                    setTimeout(() => setConfirmDeleteAccount(false), 4000);
                    return;
                  }
                  await onDeleteAccount(editingAccount.id);
                  setAccountSheetOpen(false);
                }}
                className="rounded-[15px] border border-[var(--red)]/25 bg-[var(--red-soft)] px-4 py-3 text-[14px] font-semibold text-[var(--red)]"
              >
                {confirmDeleteAccount ? "Confirmer ?" : "Supprimer"}
              </button>
            )}
            <button
              type="submit"
              disabled={savingAcc}
              className="apple-btn-primary flex-1 rounded-[15px] py-3 text-[15px] font-semibold"
            >
              {savingAcc ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* BottomSheet Import relevé bancaire (CSV & PDF) avec anti-doublons */}
      <BottomSheet
        open={csvSheetOpen}
        onClose={() => setCsvSheetOpen(false)}
        title="Importer un relevé bancaire (CSV ou PDF)"
        subtitle="Belfius, BNP, ING, CBC/KBC, Revolut, BoursoBank, Crédit Agricole… · anti-doublons intégré"
      >
        <div className="space-y-4">
          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Compte cible</label>
            <AppleSelect
              value={csvAccountId}
              onChange={setCsvAccountId}
              options={data.accounts.map((a) => ({
                value: a.id,
                label: a.name,
                hint: a.institution || ROLE_LABELS[a.role],
              }))}
            />
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-[18px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-6 text-center transition hover:border-[var(--brand)]">
            {parsingStatement ? (
              <>
                <FileText className="h-6 w-6 animate-pulse text-[var(--brand-strong)]" />
                <span className="mt-2 text-[14px] font-medium">Analyse sécurisée du relevé en cours…</span>
                <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Extraction 100 % en mémoire vive (aucun fichier enregistré)
                </span>
              </>
            ) : (
              <>
                <Upload className="h-6 w-6 text-[var(--brand-strong)]" />
                <span className="mt-2 text-[14px] font-medium">Sélectionner un relevé .PDF ou .CSV</span>
                <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Extrait PDF bancaire (Belfius, BNP, Revolut, BoursoBank…) ou CSV · PDF max 8 Mo, CSV max 5 Mo
                </span>
              </>
            )}
            <input
              type="file"
              accept=".csv,text/csv,.pdf,application/pdf"
              disabled={parsingStatement}
              onChange={handleStatementFile}
              className="hidden"
            />
          </label>

          <p className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
            <span>
              Vérification anti-scripts active · fichier analysé uniquement en mémoire vive et jamais stocké.
            </span>
          </p>

          {csvError && (
            <div className="flex items-start gap-2 rounded-[14px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--red)]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{csvError}</span>
            </div>
          )}

          {csvFeedback && (
            <div className="flex items-center gap-2 rounded-[14px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--brand-strong)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{csvFeedback}</span>
            </div>
          )}

          {csvPreview.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-[var(--brand-strong)]">
                  {csvPreview.length} opération{csvPreview.length > 1 ? "s" : ""} prête{csvPreview.length > 1 ? "s" : ""}
                  {csvDetectedBank ? ` · ${csvDetectedBank}` : ""} ({csvSource.toUpperCase()})
                </p>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Doublons ignorés automatiquement
                </span>
              </div>

              <div className="max-h-60 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3">
                {csvPreview.slice(0, 40).map((item, idx) => (
                  <div key={`${item.occurred_on}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-[12px]">
                    <div className="min-w-0 flex-1 pr-1">
                      <p className="truncate font-medium">{item.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[var(--text-muted)]">
                        <span>{item.occurred_on}</span>
                        {item.kind === "expense" ? (
                          <select
                            aria-label={`Catégorie pour ${item.title}`}
                            value={item.category}
                            onChange={(e) => {
                              const nextCat = e.target.value;
                              const merchantKey = normalizeMerchantKey(item.title);
                              saveLocalCsvRule(item.title, nextCat);
                              setCsvPreview((prev) =>
                                prev.map((row, rowIdx) =>
                                  rowIdx === idx ||
                                  (merchantKey.length >= 3 &&
                                    row.kind === "expense" &&
                                    normalizeMerchantKey(row.title) === merchantKey)
                                    ? { ...row, category: nextCat }
                                    : row
                                )
                              );
                              setCsvFeedback(
                                `Règle mémorisée : « ${item.title.slice(0, 24)} » → ${nextCat} pour tes prochains imports.`
                              );
                            }}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-control)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]"
                          >
                            {["Vie courante", "Courses", "Carburant & Mobilité", "Restos & Sorties", "Logement & Factures", "Santé & Pharmacie", "Shopping", "Loisirs & Culture", "Abonnements & Tech", "Famille & Enfants", "Autre"].map((catOpt) => (
                              <option key={catOpt} value={catOpt}>
                                {catOpt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>· {item.category}</span>
                        )}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${
                        item.kind === "income" ? "text-[var(--green)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {item.kind === "income" ? "+" : "−"}
                      {formatEur(item.amount)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Retirer ${item.title}`}
                      onClick={() => setCsvPreview((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded-md p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-control)] hover:text-[var(--red)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                {csvPreview.length > 40 && (
                  <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
                    + {csvPreview.length - 40} autres opérations détectées (toutes seront importées)
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2.5 text-[12px]">
                <input
                  type="checkbox"
                  checked={csvUpdateBalance}
                  onChange={(e) => setCsvUpdateBalance(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[var(--brand)]"
                />
                <span>
                  <strong className="font-semibold text-[var(--text-primary)]">
                    Ajuster aussi le solde actuel du compte
                  </strong>
                  <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                    Décoche si tu importes un mois passé déjà reflété dans ton solde bancaire actuel.
                  </span>
                </span>
              </label>

              <button
                type="button"
                disabled={importingCsv}
                onClick={confirmCsvImport}
                className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
              >
                {importingCsv ? "Import en cours..." : `Importer les ${csvPreview.length} opérations`}
              </button>
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
