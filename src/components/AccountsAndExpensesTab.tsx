"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Upload,
  Trash2,
  Search,
  ShieldCheck,
  Pencil,
  Target,
  X,
  CheckCircle2,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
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
  computeMonthlySummary,
  formatEur,
  formatShortDate,
  getLocalIsoDate,
  round2,
  TAX_CATEGORIES,
} from "@/lib/budget";
import {
  SMART_CATEGORIES,
  getCategoryMeta,
  detectSmartCategory,
} from "@/lib/smart-categories";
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
  onOpenQuickExpense: () => void;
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
  }) => Promise<void>;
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
  }) => Promise<void>;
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
  }) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onBulkImportCsv: (
    accountId: string | null,
    items: {
      title: string;
      amount: number;
      kind: "income" | "expense";
      occurred_on: string;
      category: string;
    }[]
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
  }) => Promise<void>;
  onContributeGoal: (id: string, delta: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Compte principal",
  savings: "Compte épargne",
  daily: "Vie courante",
  other: "Autre compte",
};

const GOAL_ICONS = ["🛡️", "✈️", "🚗", "🏠", "🎓", "💻", "🎁", "🎯"];
const GOAL_COLORS = ["#5eead4", "#7aa2f7", "#d4a853", "#a78bfa", "#e07a7a"];

/** Parse une ligne CSV en respectant les guillemets RFC-4180 (ex: "DELHAIZE, BRUXELLES"). */
function parseCsvLine(line: string, sep: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

/** Parse un montant bancaire belge/EU : "+2 850,00 €", "-1.250,45", "1,250.50", "-42,50". */
function parseBelgianAmount(raw: string): number | null {
  const cleaned = raw.replace(/[\s\u00A0\u202F€EUR]/gi, "").trim();
  if (!/^[+-]?\d[\d.,]*$/.test(cleaned)) return null;

  let normalized = cleaned;
  const lastComma = normalized.lastIndexOf(",");
  const lastDot = normalized.lastIndexOf(".");

  if (lastComma > -1 && lastDot > -1) {
    if (lastComma > lastDot) {
      // Format européen : 1.250,50
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      // Format anglo-saxon : 1,250.50
      normalized = normalized.replace(/,/g, "");
    }
  } else if (lastComma > -1) {
    const decimals = normalized.length - lastComma - 1;
    normalized = decimals === 3 ? normalized.replace(/,/g, "") : normalized.replace(",", ".");
  } else if (lastDot > -1) {
    const decimals = normalized.length - lastDot - 1;
    if (decimals === 3 && (normalized.match(/\./g)?.length ?? 0) >= 1) {
      normalized = normalized.replace(/\./g, "");
    }
  }

  const val = Number(normalized);
  return Number.isFinite(val) && val !== 0 ? val : null;
}

export function AccountsAndExpensesTab({
  data,
  initialSubView = "accounts",
  onOpenQuickExpense,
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
  const [selectedAccountFilter, setSelectedAccountFilter] = useState<string>("all");

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);
  const [selectedKindFilter, setSelectedKindFilter] = useState<"all" | TransactionKind>("all");
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>("all");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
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
  const [savingAcc, setSavingAcc] = useState(false);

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
  const [goalIcon, setGoalIcon] = useState("🎯");
  const [goalColor, setGoalColor] = useState("#5eead4");
  const [goalNotes, setGoalNotes] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);

  // Import CSV
  const [csvAccountId, setCsvAccountId] = useState<string>(data.accounts[0]?.id ?? "");
  const [csvPreview, setCsvPreview] = useState<
    {
      title: string;
      amount: number;
      kind: "income" | "expense";
      occurred_on: string;
      category: string;
    }[]
  >([]);
  const [csvFeedback, setCsvFeedback] = useState<string | null>(null);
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

  // Mois disponibles pour filtrage rapide
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of data.transactions) {
      if (tx.occurred_on && tx.occurred_on.length >= 7) {
        set.add(tx.occurred_on.slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [data.transactions]);

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.transactions.filter((tx) => {
      if (selectedAccountFilter !== "all") {
        if (tx.account_id !== selectedAccountFilter && tx.to_account_id !== selectedAccountFilter) {
          return false;
        }
      }
      if (selectedKindFilter !== "all" && tx.kind !== selectedKindFilter) {
        return false;
      }
      if (selectedMonthFilter !== "all" && !tx.occurred_on.startsWith(selectedMonthFilter)) {
        return false;
      }
      if (selectedCategoryFilter && tx.category !== selectedCategoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${tx.title} ${tx.category} ${tx.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    data.transactions,
    selectedAccountFilter,
    selectedKindFilter,
    selectedMonthFilter,
    selectedCategoryFilter,
    searchQuery,
  ]);

  // Groupement des mouvements par date (style Apple Wallet / Revolut)
  const groupedTxByDate = useMemo(() => {
    const groups = new Map<string, typeof filteredTx>();
    for (const tx of filteredTx) {
      const key = tx.occurred_on || "Sans date";
      const list = groups.get(key) ?? [];
      list.push(tx);
      groups.set(key, list);
    }
    return Array.from(groups.entries());
  }, [filteredTx]);

  // Synthèse par catégorie intelligente (toutes les dépenses du compte sélectionné)
  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const tx of data.transactions) {
      if (tx.kind !== "expense") continue;
      if (selectedAccountFilter !== "all" && tx.account_id !== selectedAccountFilter) continue;
      if (selectedMonthFilter !== "all" && !tx.occurred_on.startsWith(selectedMonthFilter)) continue;
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      total += tx.amount;
    }
    return {
      total,
      entries: Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    };
  }, [data.transactions, selectedAccountFilter, selectedMonthFilter]);

  const goals = data.savingsGoals ?? [];
  const totalAllocatedGoals = useMemo(
    () => round2(goals.reduce((s, g) => s + g.current_amount, 0)),
    [goals]
  );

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
    setAccIban(acc.iban ?? "");
    setAccLast4(acc.card_last4 ?? "");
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
    const amount = Number(txAmountStr.replace(",", "."));
    if (!txTitle.trim() || !Number.isFinite(amount) || amount <= 0) return;
    setSavingTx(true);
    try {
      await onUpdateTransaction({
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
      setEditingTx(null);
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
    setGoalIcon("🎯");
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
    setGoalIcon(g.icon || "🎯");
    setGoalColor(g.color || "#5eead4");
    setGoalNotes(g.notes || "");
    setGoalSheetOpen(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(goalTargetStr.replace(",", "."));
    const current = Number(goalCurrentStr.replace(",", "."));
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0 || !Number.isFinite(current)) {
      return;
    }
    setSavingGoal(true);
    try {
      await onSaveGoal({
        id: editingGoal?.id,
        title: goalTitle.trim(),
        target_amount: target,
        current_amount: Math.max(0, current),
        target_date: goalDate || null,
        icon: goalIcon,
        color: goalColor,
        notes: goalNotes.trim(),
      });
      setGoalSheetOpen(false);
    } finally {
      setSavingGoal(false);
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const balance = Number(accBalanceStr.replace(",", "."));
    if (!accName.trim() || !Number.isFinite(balance)) return;
    const cleanIban = accIban.replace(/\s+/g, "").toUpperCase();
    const cleanLast4 = accLast4.replace(/\D/g, "").slice(-4);
    setSavingAcc(true);
    try {
      if (editingAccount) {
        await onUpdateAccount({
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
        await onCreateAccount({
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
      setAccountSheetOpen(false);
    } finally {
      setSavingAcc(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Permettre de re-sélectionner le même fichier si besoin
    e.target.value = "";
    if (!file) return;
    setCsvFeedback(null);

    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      setCsvFeedback("Le fichier CSV semble vide ou ne contient pas de lignes d'opérations.");
      return;
    }

    // Détection automatique du séparateur (; chez Belfius/ING/BNP, , chez Revolut)
    const header = lines[0];
    const sep = (header.match(/;/g)?.length ?? 0) >= (header.match(/,/g)?.length ?? 0) ? ";" : ",";
    const parsed: {
      title: string;
      amount: number;
      kind: "income" | "expense";
      occurred_on: string;
      category: string;
    }[] = [];

    for (let i = 1; i < lines.length && parsed.length < 200; i++) {
      const cols = parseCsvLine(lines[i], sep);
      if (cols.length < 2) continue;

      // Détection date (YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY)
      const dateCol = cols.find(
        (c) => /^\d{4}-\d{2}-\d{2}/.test(c) || /^\d{2}[/.-]\d{2}[/.-]\d{4}/.test(c)
      );
      let isoDate = getLocalIsoDate();
      if (dateCol) {
        if (/^\d{4}-\d{2}-\d{2}/.test(dateCol)) {
          isoDate = dateCol.slice(0, 10);
        } else {
          const [dd, mm, yyyy] = dateCol.slice(0, 10).split(/[/.-]/);
          if (dd && mm && yyyy) isoDate = `${yyyy}-${mm}-${dd}`;
        }
      }

      // Détection montant belge/EU (+2 850,00, -1.250,45, 42,50 €)
      let amountCol: string | undefined;
      let parsedVal: number | null = null;
      for (let idx = cols.length - 1; idx >= 0; idx--) {
        const candidate = cols[idx];
        if (!candidate || candidate === dateCol) continue;
        // Ignorer un IBAN ou un code postal pur
        if (/^[A-Z]{2}\d{2}/.test(candidate.replace(/\s+/g, ""))) continue;
        const val = parseBelgianAmount(candidate);
        if (val !== null) {
          amountCol = candidate;
          parsedVal = val;
          break;
        }
      }
      if (parsedVal === null) continue;

      const labelCol =
        cols.find(
          (c) =>
            c !== dateCol &&
            c !== amountCol &&
            c.length > 2 &&
            !/^EUR$/i.test(c) &&
            !/^[A-Z]{2}\d{10,}/.test(c.replace(/\s+/g, ""))
        ) ?? "Opération importée";
      const detected = detectSmartCategory(labelCol);

      parsed.push({
        title: labelCol.slice(0, 110),
        amount: round2(Math.abs(parsedVal)),
        kind: parsedVal >= 0 ? "income" : "expense",
        occurred_on: isoDate,
        category: parsedVal >= 0 ? "Revenus" : detected?.id ?? "Vie courante",
      });
    }

    if (parsed.length === 0) {
      setCsvFeedback("Aucune opération valide détectée. Vérifiez le format de votre relevé CSV.");
    }
    setCsvPreview(parsed);
  };

  const confirmCsvImport = async () => {
    if (csvPreview.length === 0) return;
    setImportingCsv(true);
    try {
      const meta = await onBulkImportCsv(csvAccountId || null, csvPreview);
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

  const formatMonthOption = (ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    if (!y || !m) return ym;
    return new Intl.DateTimeFormat("fr-BE", { month: "long", year: "numeric" }).format(
      new Date(y, m - 1, 1)
    );
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Apple Segmented Control : Comptes & Projets / Historique par mois */}
      <div className="apple-segmented grid grid-cols-2 text-[12.5px] font-semibold sm:text-[13px]">
        <button
          type="button"
          onClick={() => setSubView("accounts")}
          className={`rounded-[12px] py-2 transition ${
            subView === "accounts" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Comptes & Projets
        </button>
        <button
          type="button"
          onClick={() => setSubView("history")}
          className={`rounded-[12px] py-2 transition ${
            subView === "history" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
          }`}
        >
          Historique par mois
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
              setCsvSheetOpen(true);
            }}
            className="flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 text-[13px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
          >
            <Upload className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={openNewAccount}
            className="apple-btn-primary flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-[14px] px-3 text-[13px] font-semibold"
          >
            <Plus className="h-4 w-4 shrink-0 stroke-[2.5]" />
            <span>Nouveau compte</span>
          </button>
        </div>
      </section>

      {/* Cartes Multi-Comptes au format authentique Carte de Crédit (ISO 7810 — ratio 1.586:1) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {data.accounts.map((acc, idx) => (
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
            fallbackIndex={idx}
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
          />
        ))}
      </div>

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

        {goals.length === 0 ? (
          <p className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/50 px-4 py-5 text-center text-[12.5px] text-[var(--text-muted)]">
            Créez une cagnotte (Fonds d&apos;urgence, Vacances, Auto…) pour donner un but clair à votre épargne libre.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {goals.map((g) => {
              const pct = g.target_amount > 0 ? Math.min(100, Math.round((g.current_amount / g.target_amount) * 100)) : 0;
              const remaining = round2(Math.max(0, g.target_amount - g.current_amount));
              return (
                <div
                  key={g.id}
                  className="rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)]/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-white/[0.05] text-[18px]">
                        {g.icon}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-semibold">{g.title}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {remaining <= 0
                            ? "Objectif atteint !"
                            : `Reste ${formatEur(remaining)}${g.target_date ? ` · ${formatShortDate(g.target_date)}` : ""}`}
                        </p>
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
                    <strong style={{ color: g.color }}>{formatEur(g.current_amount)}</strong>
                    <span className="text-[var(--text-muted)]">
                      {pct} % · cible {formatEur(g.target_amount)}
                    </span>
                  </div>

                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: g.color, opacity: 0.85 }}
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

      {/* Répartition par catégories intelligentes — Cartes tactiles Apple Liquid Glass */}
      {categoryBreakdown.entries.length > 0 && (
        <section className="apple-card p-5">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight">Dépenses par catégorie</h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Touchez une carte pour filtrer les mouvements en dessous
              </p>
            </div>
            <div className="text-right">
              <span className="display-figure text-[17px] font-bold">
                {formatEur(categoryBreakdown.total)}
              </span>
              {selectedCategoryFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter(null)}
                  className="block text-[11px] font-semibold text-[var(--brand-strong)]"
                >
                  Réinitialiser filtre
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {categoryBreakdown.entries.map(([catName, total]) => {
              const meta = getCategoryMeta(catName);
              const pct = Math.max(
                2,
                Math.round((total / Math.max(1, categoryBreakdown.total)) * 100)
              );
              const active = selectedCategoryFilter === catName;
              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() =>
                    setSelectedCategoryFilter((prev) => (prev === catName ? null : catName))
                  }
                  className={`rounded-[18px] border p-3 text-left transition active:scale-[0.97] ${
                    active
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] shadow-md"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex h-8 w-8 items-center justify-center rounded-[11px] text-[15px]"
                      style={{ backgroundColor: `${meta.color}22` }}
                    >
                      {meta.emoji}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums"
                      style={{
                        backgroundColor: `${meta.color}20`,
                        color: meta.color,
                      }}
                    >
                      {pct} %
                    </span>
                  </div>
                  <p className="mt-2.5 truncate text-[12px] font-medium text-[var(--text-secondary)]">
                    {catName}
                  </p>
                  <p className="display-figure mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                    {formatEur(total)}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/15">
                    <div
                      style={{ width: `${pct}%`, backgroundColor: meta.color }}
                      className="h-full rounded-full"
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Journal des dépenses & mouvements — Filtres complets + Édition directe */}
      <section className="apple-card p-5">
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[16px] font-semibold tracking-tight">Dépenses & mouvements</h3>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {filteredTx.length} opération{filteredTx.length > 1 ? "s" : ""} affichée
              {filteredTx.length > 1 ? "s" : ""}
              {selectedCategoryFilter ? ` · ${selectedCategoryFilter}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenQuickExpense}
            className="apple-btn-primary flex items-center gap-1 rounded-full px-3.5 py-2 text-[12px] font-semibold"
          >
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" /> Encoder
          </button>
        </div>

        {/* Recherche + bouton effacer */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher un magasin, une catégorie ou une note..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="apple-input w-full py-2.5 pl-10 pr-9 text-[14px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filtre Type + Mois */}
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {(
              [
                { id: "all", label: "Tout" },
                { id: "expense", label: "Dépenses" },
                { id: "income", label: "Rentrées" },
                { id: "transfer", label: "Virements" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedKindFilter(opt.id)}
                className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition ${
                  selectedKindFilter === opt.id
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {availableMonths.length > 0 && (
            <select
              value={selectedMonthFilter}
              onChange={(e) => setSelectedMonthFilter(e.target.value)}
              aria-label="Filtrer par mois"
              className="apple-input rounded-full px-3 py-1 text-[11.5px] font-semibold capitalize"
            >
              <option value="all">Tous les mois</option>
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatMonthOption(ym)}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Filtre par compte */}
        <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedAccountFilter("all")}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
              selectedAccountFilter === "all"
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
              onClick={() => setSelectedAccountFilter(acc.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition ${
                selectedAccountFilter === acc.id
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: acc.color }} />
              {acc.name}
            </button>
          ))}
        </div>

        {groupedTxByDate.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
            Aucune opération trouvée pour ce filtre.
          </p>
        ) : (
          <div className="space-y-4">
            {groupedTxByDate.map(([dateKey, items]) => (
              <div key={dateKey} className="space-y-1.5">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  {formatShortDate(dateKey)}
                </p>
                <div className="divide-y divide-[var(--border-subtle)] rounded-[18px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5">
                  {items.map((tx) => {
                    const cat = getCategoryMeta(tx.category);
                    const fromAcc = data.accounts.find((a) => a.id === tx.account_id);
                    const toAcc = data.accounts.find((a) => a.id === tx.to_account_id);
                    return (
                      <div key={tx.id} className="flex items-start gap-3 py-3">
                        <span
                          className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] text-[17px]"
                          style={{
                            backgroundColor:
                              tx.kind === "transfer" ? "var(--blue-soft)" : `${cat.color}22`,
                          }}
                        >
                          {tx.kind === "transfer" ? "↔️" : cat.emoji}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                            {tx.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                            {fromAcc && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-card)] px-2 py-0.5 font-medium">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: fromAcc.color }}
                                />
                                {tx.kind === "transfer"
                                  ? `${fromAcc.name} → ${toAcc?.name ?? "?"}`
                                  : fromAcc.name}
                              </span>
                            )}
                            <span>{tx.category}</span>
                          </div>
                          {tx.notes && (
                            <p className="mt-1.5 inline-block rounded-[10px] bg-[var(--bg-card)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)]">
                              {tx.notes}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <span
                            className={`mr-0.5 text-[14.5px] font-bold tabular-nums ${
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
                          <button
                            type="button"
                            onClick={() => openEditTx(tx)}
                            aria-label="Modifier cette opération"
                            className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--brand-strong)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {confirmDeleteTxId === tx.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteTransaction(tx.id);
                                setConfirmDeleteTxId(null);
                              }}
                              className="rounded-full bg-[var(--red)] px-2 py-0.5 text-[10px] font-bold text-white"
                            >
                              Confirmer ?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteTxId(tx.id);
                                setTimeout(() => setConfirmDeleteTxId(null), 4000);
                              }}
                              aria-label="Supprimer cette opération"
                              className="rounded-full p-1 text-[var(--text-muted)] transition hover:text-[var(--red)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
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
                  ...SMART_CATEGORIES.map((c) => ({ value: c.id, label: `${c.emoji} ${c.id}` })),
                  { value: "Revenus", label: "💰 Revenus" },
                  { value: "Virement interne", label: "↔️ Virement interne" },
                  { value: "Provisions & Épargne", label: "🏦 Provisions & Épargne" },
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
        subtitle="Donnez un objectif concret à votre épargne libre"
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
              {GOAL_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setGoalIcon(ic)}
                  className={`flex h-9 w-9 items-center justify-center rounded-[11px] border text-[17px] transition ${
                    goalIcon === ic
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                  }`}
                >
                  {ic}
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
              balance={Number(accBalanceStr.replace(",", ".")) || 0}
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
                  { value: "daily", label: "Vie courante (Revolut)", hint: "Reste à vivre mensuel" },
                  { value: "other", label: "Autre compte", hint: "Compte secondaire ou projets" },
                ]}
              />
            </div>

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
          </div>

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

          <div className="apple-card space-y-3.5 p-4">
            <div className="flex items-start gap-2 rounded-[12px] border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
              <span>
                L&apos;IBAN reste masqué sur la carte (bouton œil + copie 1 tap, re-masquage auto 15 s).
                Ne saisissez jamais les 16 chiffres ni le CVV d&apos;une carte bancaire.
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Numéro de compte IBAN (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex. BE68 5390 0754 7034"
                value={accIban}
                onChange={(e) => setAccIban(e.target.value.toUpperCase())}
                className="apple-input w-full px-3.5 py-2.5 font-mono text-[14px] uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                4 derniers chiffres de la carte (optionnel)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                placeholder="Ex. 4821"
                value={accLast4}
                onChange={(e) => setAccLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                className="apple-input w-32 px-3.5 py-2.5 font-mono text-[14px]"
              />
            </div>
          </div>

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

      {/* BottomSheet Import CSV belge avec anti-doublons */}
      <BottomSheet
        open={csvSheetOpen}
        onClose={() => setCsvSheetOpen(false)}
        title="Importer un relevé bancaire (CSV)"
        subtitle="Compatible Belfius, Revolut, ING, BNP — anti-doublons intégré"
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
            <Upload className="h-6 w-6 text-[var(--brand-strong)]" />
            <span className="mt-2 text-[14px] font-medium">Sélectionner un fichier .CSV</span>
            <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Gère les guillemets, montants belges (1.250,00 / +2850,00) et ignore les doublons
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
          </label>

          {csvFeedback && (
            <div className="flex items-center gap-2 rounded-[14px] border border-[var(--brand)]/30 bg-[var(--brand-soft)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--brand-strong)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{csvFeedback}</span>
            </div>
          )}

          {csvPreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-[var(--brand-strong)]">
                {csvPreview.length} opérations détectées (les doublons existants seront ignorés)
              </p>
              <div className="max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3">
                {csvPreview.slice(0, 15).map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between py-2 text-[12px]">
                    <div className="min-w-0 pr-2">
                      <p className="truncate font-medium">{item.title}</p>
                      <p className="text-[var(--text-muted)]">
                        {item.occurred_on} · {item.category}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-semibold tabular-nums ${
                        item.kind === "income" ? "text-[var(--green)]" : "text-[var(--text-primary)]"
                      }`}
                    >
                      {item.kind === "income" ? "+" : "−"}
                      {formatEur(item.amount)}
                    </span>
                  </div>
                ))}
              </div>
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
