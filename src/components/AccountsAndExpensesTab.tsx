"use client";

import { useMemo, useState } from "react";
import {
  Plus,
  Upload,
  Trash2,
  Search,
  ShieldCheck,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AppleSelect } from "./AppleSelect";
import { BankColorPicker, detectBankPreset } from "./BankColorPicker";
import {
  BankCardVisual,
  CARD_NETWORK_OPTIONS,
  CARD_TIER_OPTIONS,
} from "./BankCardVisual";
import { computeMonthlySummary, formatEur, formatShortDate } from "@/lib/budget";
import { getCategoryMeta, detectSmartCategory } from "@/lib/smart-categories";
import type { Account, AccountRole, BootstrapPayload, CardNetwork, CardTier } from "@/lib/types";

interface AccountsAndExpensesTabProps {
  data: BootstrapPayload;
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
  onDeleteTransaction: (id: string) => Promise<void>;
  onBulkImportCsv: (
    accountId: string | null,
    items: { title: string; amount: number; kind: "income" | "expense"; occurred_on: string; category: string }[]
  ) => Promise<void>;
}

const ROLE_LABELS: Record<AccountRole, string> = {
  main: "Compte principal",
  savings: "Compte épargne",
  daily: "Vie courante",
  other: "Autre compte",
};

const ROLE_BADGE_LABELS: Record<AccountRole, string> = {
  main: "PRINCIPAL",
  savings: "ÉPARGNE & LISSAGE",
  daily: "VIE COURANTE",
  other: "SECONDAIRE",
};

export function AccountsAndExpensesTab({
  data,
  onOpenQuickExpense,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
  onDeleteTransaction,
  onBulkImportCsv,
}: AccountsAndExpensesTabProps) {
  const [selectedAccountFilter, setSelectedAccountFilter] = useState<string>("all");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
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

  // Import CSV
  const [csvAccountId, setCsvAccountId] = useState<string>(data.accounts[0]?.id ?? "");
  const [csvPreview, setCsvPreview] = useState<
    { title: string; amount: number; kind: "income" | "expense"; occurred_on: string; category: string }[]
  >([]);
  const [importingCsv, setImportingCsv] = useState(false);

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

  const filteredTx = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.transactions.filter((tx) => {
      if (selectedAccountFilter !== "all") {
        if (tx.account_id !== selectedAccountFilter && tx.to_account_id !== selectedAccountFilter) {
          return false;
        }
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
  }, [data.transactions, selectedAccountFilter, selectedCategoryFilter, searchQuery]);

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
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
      total += tx.amount;
    }
    return {
      total,
      entries: Array.from(map.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
    };
  }, [data.transactions, selectedAccountFilter]);

  const openNewAccount = () => {
    setEditingAccount(null);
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
    if (!file) return;
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return;

    const sep = lines[0].includes(";") ? ";" : ",";
    const parsed: {
      title: string;
      amount: number;
      kind: "income" | "expense";
      occurred_on: string;
      category: string;
    }[] = [];

    for (let i = 1; i < lines.length && parsed.length < 150; i++) {
      const cols = lines[i].split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
      if (cols.length < 2) continue;

      // Détection souple : date, libellé, montant (compatible Belfius, Revolut, ING, BNP)
      const dateCol = cols.find((c) => /^\d{4}-\d{2}-\d{2}/.test(c) || /^\d{2}[/-]\d{2}[/-]\d{4}/.test(c));
      let isoDate = new Date().toISOString().slice(0, 10);
      if (dateCol) {
        if (/^\d{4}-\d{2}-\d{2}/.test(dateCol)) {
          isoDate = dateCol.slice(0, 10);
        } else {
          const [dd, mm, yyyy] = dateCol.split(/[/-]/);
          if (dd && mm && yyyy) isoDate = `${yyyy}-${mm}-${dd}`;
        }
      }

      const amountCol = [...cols]
        .reverse()
        .find((c) => /^-?\d+([.,]\d{1,2})?$/.test(c.replace(/\s|€/g, "")));
      if (!amountCol) continue;
      const val = Number(amountCol.replace(/\s|€/g, "").replace(",", "."));
      if (!Number.isFinite(val) || val === 0) continue;

      const labelCol =
        cols.find((c) => c !== dateCol && c !== amountCol && c.length > 2) ?? "Opération importée";
      const detected = detectSmartCategory(labelCol);

      parsed.push({
        title: labelCol.slice(0, 90),
        amount: Math.abs(val),
        kind: val >= 0 ? "income" : "expense",
        occurred_on: isoDate,
        category: val >= 0 ? "Revenus" : detected?.id ?? "Vie courante",
      });
    }

    setCsvPreview(parsed);
  };

  const confirmCsvImport = async () => {
    if (csvPreview.length === 0) return;
    setImportingCsv(true);
    try {
      await onBulkImportCsv(csvAccountId || null, csvPreview);
      setCsvPreview([]);
      setCsvSheetOpen(false);
    } finally {
      setImportingCsv(false);
    }
  };

  const savingsTotal = Math.max(1, summary.savingsAccountBalance);
  const provPct = Math.min(100, Math.round((summary.totalProvisionedReserve / savingsTotal) * 100));

  return (
    <div className="space-y-4 pb-6">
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
            onClick={() => setCsvSheetOpen(true)}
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

      {/* Journal des dépenses & mouvements — Groupés par date façon Apple Wallet */}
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

        {/* Recherche */}
        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            placeholder="Rechercher un magasin, une catégorie ou une note..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="apple-input w-full py-2.5 pl-10 pr-3.5 text-[14px]"
          />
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
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`text-[15px] font-bold tabular-nums ${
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
                            onClick={() => onDeleteTransaction(tx.id)}
                            aria-label="Supprimer"
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--red)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      {/* BottomSheet Compte — harmonisé Apple Liquid Glass */}
      <BottomSheet
        open={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        title={editingAccount ? "Modifier le compte" : "Ajouter un compte"}
        subtitle="Belfius, Revolut, épargne ou compte secondaire"
      >
        <form onSubmit={handleSaveAccount} className="space-y-4">
          {/* Aperçu en direct de votre carte bancaire */}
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

          {/* Personnalisation visuelle de la carte : Réseau & Finition */}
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

          {/* Numéro de compte IBAN (masqué par défaut) & 4 derniers chiffres carte */}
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
                  await onDeleteAccount(editingAccount.id);
                  setAccountSheetOpen(false);
                }}
                className="rounded-[15px] border border-[var(--red)]/25 bg-[var(--red-soft)] px-4 py-3 text-[14px] font-semibold text-[var(--red)]"
              >
                Supprimer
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

      {/* BottomSheet Import CSV */}
      <BottomSheet
        open={csvSheetOpen}
        onClose={() => setCsvSheetOpen(false)}
        title="Importer un relevé bancaire (CSV)"
        subtitle="Compatible Belfius, Revolut, ING, BNP — auto-catégorisé"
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

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-[18px] border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] px-4 py-6 text-center">
            <Upload className="h-6 w-6 text-[var(--brand-strong)]" />
            <span className="mt-2 text-[14px] font-medium">Sélectionner un fichier .CSV</span>
            <span className="mt-0.5 text-[12px] text-[var(--text-muted)]">
              Analyse locale instantanée avant import
            </span>
            <input type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="hidden" />
          </label>

          {csvPreview.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] font-semibold text-[var(--brand-strong)]">
                {csvPreview.length} opérations détectées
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
