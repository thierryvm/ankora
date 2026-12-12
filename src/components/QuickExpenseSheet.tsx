"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Calendar,
  StickyNote,
  Receipt,
  ArrowLeftRight,
  ChevronDown,
  Plus,
  AlertCircle,
  X,
  RotateCcw,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { CategoryIcon } from "./CategoryIcon";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { BankLogo } from "./BankLogos";
import { formatEur, getLocalIsoDate, TAX_CATEGORIES } from "@/lib/budget";
import {
  detectSmartCategory,
  FREQUENT_MERCHANTS,
  getCategoryMeta,
  SMART_CATEGORIES,
  type FrequentMerchant,
} from "@/lib/smart-categories";
import type { Account, Transaction, TransactionKind } from "@/lib/types";

interface QuickExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
  transactions?: Transaction[];
  onSubmit: (payload: {
    title: string;
    amount: number;
    kind: TransactionKind;
    account_id: string | null;
    to_account_id: string | null;
    category: string;
    tax_category: string | null;
    receipt_label: string | null;
    occurred_on: string;
    notes: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const QUICK_AMOUNTS = [10, 20, 50, 100];
const CATEGORY_PREFS_KEY = "ankora_category_prefs_v1";

interface CategoryPrefs {
  added: string[];
  renamed: Record<string, string>;
  hidden: string[];
}

function loadCategoryPrefs(): CategoryPrefs {
  if (typeof window === "undefined") return { added: [], renamed: {}, hidden: [] };
  try {
    const raw = window.localStorage.getItem(CATEGORY_PREFS_KEY);
    if (!raw) return { added: [], renamed: {}, hidden: [] };
    const parsed = JSON.parse(raw) as Partial<CategoryPrefs>;
    return {
      added: Array.isArray(parsed.added) ? parsed.added.filter((v) => typeof v === "string") : [],
      renamed: parsed.renamed && typeof parsed.renamed === "object" ? parsed.renamed : {},
      hidden: Array.isArray(parsed.hidden) ? parsed.hidden.filter((v) => typeof v === "string") : [],
    };
  } catch {
    return { added: [], renamed: {}, hidden: [] };
  }
}

function saveCategoryPrefs(prefs: CategoryPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATEGORY_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restrictions
  }
}

export function QuickExpenseSheet({
  open,
  onClose,
  accounts,
  transactions = [],
  onSubmit,
}: QuickExpenseSheetProps) {
  const defaultExpenseAccount =
    accounts.find((a) => a.role === "daily")?.id ??
    accounts.find((a) => a.role === "main")?.id ??
    accounts[0]?.id ??
    "";
  const defaultMainAccount =
    accounts.find((a) => a.role === "main")?.id ?? accounts[0]?.id ?? "";
  const defaultSavingsAccount =
    accounts.find((a) => a.role === "savings")?.id ?? accounts[1]?.id ?? "";

  const [kind, setKind] = useState<TransactionKind>("expense");
  const [entryMode, setEntryMode] = useState<"detailed" | "express">("detailed");
  const [expressBusyCat, setExpressBusyCat] = useState<string | null>(null);
  const [amountStr, setAmountStr] = useState("");
  const [title, setTitle] = useState("");
  const [accountId, setAccountId] = useState(defaultExpenseAccount);
  const [toAccountId, setToAccountId] = useState(defaultSavingsAccount);
  const [manualCategory, setManualCategory] = useState<string | null>(null);
  const [occurredOn, setOccurredOn] = useState(() => getLocalIsoDate());
  const [notes, setNotes] = useState("");
  const [taxCategory, setTaxCategory] = useState<string>("");
  const [receiptLabel, setReceiptLabel] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [creatingCat, setCreatingCat] = useState(false);
  const [managingCats, setManagingCats] = useState(false);
  const [editingCatKey, setEditingCatKey] = useState<string | null>(null);
  const [editingCatLabel, setEditingCatLabel] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [catPrefs, setCatPrefs] = useState<CategoryPrefs>({ added: [], renamed: {}, hidden: [] });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setCatPrefs(loadCategoryPrefs());
  }, [open]);

  const updateCatPrefs = (updater: (prev: CategoryPrefs) => CategoryPrefs) => {
    setCatPrefs((prev) => {
      const next = updater(prev);
      saveCategoryPrefs(next);
      return next;
    });
  };

  // S'assurer que le compte sélectionné existe toujours quand les comptes chargent/changent
  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setOccurredOn(getLocalIsoDate());
      const hasAcc = accounts.some((a) => a.id === accountId);
      if ((!accountId || !hasAcc) && defaultExpenseAccount) {
        setAccountId(kind === "expense" ? defaultExpenseAccount : defaultMainAccount);
      }
      const hasToAcc = accounts.some((a) => a.id === toAccountId);
      if ((!toAccountId || !hasToAcc) && defaultSavingsAccount) {
        setToAccountId(defaultSavingsAccount);
      }
    }
  }, [open, accounts, accountId, toAccountId, defaultExpenseAccount, defaultMainAccount, defaultSavingsAccount, kind]);

  // Catégories disponibles : par défaut (renommables & masquables) + ajoutées + apprises de l'historique
  const availableCategories = useMemo(() => {
    const hiddenSet = new Set(catPrefs.hidden);
    const list: { key: string; id: string; emoji: string; isCustom: boolean }[] = [];
    const seenLabels = new Set<string>();

    for (const c of SMART_CATEGORIES) {
      if (hiddenSet.has(c.id)) continue;
      const displayLabel = (catPrefs.renamed[c.id] || c.id).trim();
      if (!displayLabel || seenLabels.has(displayLabel.toLowerCase())) continue;
      seenLabels.add(displayLabel.toLowerCase());
      list.push({ key: c.id, id: displayLabel, emoji: c.emoji, isCustom: false });
    }

    for (const name of catPrefs.added) {
      if (hiddenSet.has(name)) continue;
      const displayLabel = (catPrefs.renamed[name] || name).trim();
      if (!displayLabel || seenLabels.has(displayLabel.toLowerCase())) continue;
      seenLabels.add(displayLabel.toLowerCase());
      list.push({ key: name, id: displayLabel, emoji: "🏷️", isCustom: true });
    }

    for (const tx of transactions) {
      if (tx.kind !== "expense" || !tx.category) continue;
      if (hiddenSet.has(tx.category)) continue;
      const displayLabel = (catPrefs.renamed[tx.category] || tx.category).trim();
      if (!displayLabel || seenLabels.has(displayLabel.toLowerCase())) continue;
      seenLabels.add(displayLabel.toLowerCase());
      list.push({ key: tx.category, id: displayLabel, emoji: "🏷️", isCustom: true });
    }

    return list;
  }, [transactions, catPrefs]);

  // Apprentissage prioritaire depuis vos habitudes réelles, sinon détection intelligente BE/FR/LU/DE
  const learnedFromHistory = useMemo(() => {
    const q = title.trim().toLowerCase();
    if (q.length < 2) return null;
    const match = transactions.find(
      (t) => t.kind === "expense" && t.title.trim().toLowerCase() === q
    );
    return match ? match.category : null;
  }, [title, transactions]);

  const detected = useMemo(() => detectSmartCategory(`${title} ${notes}`), [title, notes]);
  const activeCategory =
    manualCategory ??
    learnedFromHistory ??
    detected?.id ??
    (kind === "income" ? "Revenus" : kind === "transfer" ? "Virement interne" : "Vie courante");

  // Fusionne l'historique personnel + base d'enseignes BE / FR / LU / DE (priorité préfixe)
  const allMerchants = useMemo<FrequentMerchant[]>(() => {
    const seen = new Set<string>();
    const list: FrequentMerchant[] = [];

    for (const tx of transactions) {
      if (tx.kind !== "expense") continue;
      const clean = tx.title.trim();
      const key = clean.toLowerCase();
      if (!clean || seen.has(key)) continue;
      seen.add(key);
      const meta = getCategoryMeta(tx.category);
      list.push({ name: clean, category: tx.category, emoji: meta.emoji });
    }

    for (const m of FREQUENT_MERCHANTS) {
      const key = m.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
    }
    return list;
  }, [transactions]);

  const suggestedMerchants = useMemo(() => {
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim();
    const q = norm(title);
    if (!q) return allMerchants.slice(0, 12);

    const starts: FrequentMerchant[] = [];
    const contains: FrequentMerchant[] = [];
    for (const m of allMerchants) {
      const n = norm(m.name);
      if (n.startsWith(q)) starts.push(m);
      else if (n.includes(q)) contains.push(m);
    }
    return [...starts, ...contains].slice(0, 10);
  }, [title, allMerchants]);

  const parseAmount = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, "").replace(/€/g, "").replace(",", ".");
    return Number(cleaned);
  };

  const addQuickAmount = (delta: number) => {
    const current = parseAmount(amountStr) || 0;
    const next = Math.round((current + delta) * 100) / 100;
    setAmountStr(String(next).replace(".", ","));
    setErrorMsg(null);
  };

  const hasAnyInput = Boolean(
    amountStr.trim() || title.trim() || notes.trim() || manualCategory || taxCategory || receiptLabel.trim()
  );

  const resetForm = () => {
    setAmountStr("");
    setTitle("");
    setManualCategory(null);
    setNotes("");
    setTaxCategory("");
    setReceiptLabel("");
    setOccurredOn(getLocalIsoDate());
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const numeric = parseAmount(amountStr);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setErrorMsg("Indiquez un montant supérieur à 0 €.");
      return;
    }

    const effectiveAccountId = accountId || defaultMainAccount || null;
    const effectiveToAccountId =
      kind === "transfer"
        ? toAccountId && toAccountId !== effectiveAccountId
          ? toAccountId
          : accounts.find((a) => a.id !== effectiveAccountId)?.id ?? null
        : null;

    if (kind === "transfer" && !effectiveToAccountId) {
      setErrorMsg("Choisissez un compte de destination différent.");
      return;
    }

    const fallbackTitle =
      kind === "income"
        ? "Rentrée"
        : kind === "transfer"
          ? "Virement interne"
          : activeCategory || "Dépense";
    const finalTitle = title.trim() || fallbackTitle;

    setSaving(true);
    try {
      const result = await onSubmit({
        title: finalTitle,
        amount: numeric,
        kind,
        account_id: effectiveAccountId,
        to_account_id: effectiveToAccountId,
        category: activeCategory,
        tax_category: taxCategory || detected?.defaultTaxCategory || null,
        receipt_label: receiptLabel.trim() || null,
        occurred_on: occurredOn,
        notes: notes.trim(),
      });

      if (!result.ok) {
        setErrorMsg(result.error || "Impossible d'enregistrer l'opération. Réessayez.");
        return;
      }

      setAmountStr("");
      setTitle("");
      setManualCategory(null);
      setNotes("");
      setTaxCategory("");
      setReceiptLabel("");
      setErrorMsg(null);
      onClose();
    } catch {
      setErrorMsg("Connexion au serveur impossible pour le moment. Réessayez dans un instant.");
    } finally {
      setSaving(false);
    }
  };

  const handleExpressCategoryTap = async (categoryId: string) => {
    setErrorMsg(null);
    const numeric = parseAmount(amountStr);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setErrorMsg("Saisis d'abord le montant en € puis touche une catégorie.");
      return;
    }
    const effectiveAccountId = defaultExpenseAccount || defaultMainAccount || null;
    setSaving(true);
    setExpressBusyCat(categoryId);
    try {
      const result = await onSubmit({
        title: title.trim() || categoryId,
        amount: numeric,
        kind: "expense",
        account_id: effectiveAccountId,
        to_account_id: null,
        category: categoryId,
        tax_category: null,
        receipt_label: null,
        occurred_on: getLocalIsoDate(),
        notes: "",
      });
      if (!result.ok) {
        setErrorMsg(result.error || "Impossible d'enregistrer l'opération. Réessayez.");
        return;
      }
      setAmountStr("");
      setTitle("");
      setManualCategory(null);
      setErrorMsg(null);
      onClose();
    } catch {
      setErrorMsg("Connexion au serveur impossible pour le moment. Réessayez.");
    } finally {
      setSaving(false);
      setExpressBusyCat(null);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Nouvelle opération"
      subtitle="Encodage complet ou saisie express en 3 secondes"
    >
      <div className="mb-3 flex items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-1 text-[12px] font-semibold">
        <button
          type="button"
          onClick={() => {
            setEntryMode("detailed");
            setErrorMsg(null);
          }}
          className={`flex-1 rounded-[11px] py-1.5 transition ${
            entryMode === "detailed"
              ? "apple-segmented-active"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Complet (Dépense / Rentrée / Virement)
        </button>
        <button
          type="button"
          onClick={() => {
            setEntryMode("express");
            setKind("expense");
            setErrorMsg(null);
          }}
          className={`shrink-0 rounded-[11px] px-3 py-1.5 transition ${
            entryMode === "express"
              ? "apple-segmented-active"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          ⚡ Express 3 s
        </button>
      </div>

      {entryMode === "express" ? (
        <div className="space-y-4">
          <div className="apple-hero p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              Dépense rapide · 1. Montant · 2. Touche une catégorie
            </p>
            <div className="mt-2 flex items-center justify-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                autoFocus
                placeholder="0,00"
                value={amountStr}
                onChange={(e) => {
                  setAmountStr(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="display-figure w-48 bg-transparent text-center text-[44px] font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <span className="text-[24px] font-semibold text-[var(--text-muted)]">€</span>
            </div>
            <div className="mt-2.5 flex justify-center gap-1.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addQuickAmount(val)}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-1 text-[12px] font-semibold text-[var(--text-primary)] tabular-nums transition active:scale-95"
                >
                  +{val} €
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[14px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--red)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="apple-card p-3.5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {availableCategories.slice(0, 8).map((cat) => {
                const shortLabel = cat.id.split(" & ")[0];
                return (
                  <button
                    key={cat.key}
                    type="button"
                    disabled={saving}
                    onClick={() => handleExpressCategoryTap(cat.id)}
                    className="flex flex-col items-center justify-center gap-1.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-3 text-center transition hover:border-[var(--brand)] active:scale-95 disabled:opacity-50"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                      <CategoryIcon category={cat.key} className="h-4.5 w-4.5" />
                    </span>
                    <span className="text-[11.5px] font-semibold leading-tight text-[var(--text-primary)]">
                      {expressBusyCat === cat.id ? "Envoi…" : shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Segmented Control Apple haute lisibilité */}
        <div className="apple-segmented grid grid-cols-3 text-[13px] font-semibold">
          {(
            [
              { id: "expense", label: "Dépense" },
              { id: "income", label: "Rentrée" },
              { id: "transfer", label: "Virement" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setKind(item.id);
                setManualCategory(null);
                if (item.id === "income" || item.id === "transfer") {
                  setAccountId(defaultMainAccount);
                }
              }}
              className={`rounded-[12px] py-2 transition ${
                kind === item.id
                  ? "apple-segmented-active"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Zone Montant Apple Cash + raccourcis tactiles mobile */}
        <div className="apple-hero relative p-4 text-center">
          {hasAnyInput && (
            <button
              type="button"
              onClick={resetForm}
              title="Tout effacer"
              className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] active:scale-95"
            >
              <RotateCcw className="h-3 w-3" /> Effacer
            </button>
          )}
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {kind === "expense"
              ? "Dépense de vie courante"
              : kind === "income"
                ? "Rentrée ponctuelle reçue"
                : "Virement entre vos comptes"}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
            {kind === "expense"
              ? "Courses, essence, sorties… (les factures fixes se gèrent dans Factures)"
              : kind === "income"
                ? "Prime, remboursement… (les revenus mensuels se gèrent dans Factures)"
                : "Déplace de l'argent d'un de vos comptes vers un autre"}
          </p>
          <div className="mt-1 flex items-center justify-center gap-1">
            <input
              type="text"
              inputMode="decimal"
              placeholder="0,00"
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              required
              className="display-figure w-48 bg-transparent text-center text-[42px] font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <span className="text-[24px] font-semibold text-[var(--text-muted)]">€</span>
          </div>

          <div className="mt-3 flex justify-center gap-1.5">
            {QUICK_AMOUNTS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => addQuickAmount(val)}
                className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-1 text-[12px] font-semibold text-[var(--text-primary)] tabular-nums transition active:scale-95"
              >
                +{val} €
              </button>
            ))}
          </div>
        </div>

        {/* Carte Libellé + Marchands fréquents pré-chargés en 1 tap */}
        <div className="apple-card space-y-3 p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Magasin, motif ou libellé
              </label>
              {hasAnyInput && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" /> Tout effacer
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type="text"
                placeholder={
                  kind === "expense"
                    ? "Tapez ou choisissez ci-dessous (Colruyt, Intermarché...)"
                    : kind === "income"
                      ? "Ex. Salaire, Remboursement, Prime... (optionnel)"
                      : "Ex. Virement épargne, Revolut... (optionnel)"
                }
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                className="apple-input w-full py-3 pl-4 pr-10 text-[15px]"
              />
              {title.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTitle("");
                    setManualCategory(null);
                  }}
                  aria-label="Effacer le libellé"
                  className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--bg-control-strong)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] active:scale-90"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {kind === "expense" && suggestedMerchants.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-[var(--text-muted)]">
                {title.trim() ? "Suggestions instantanées" : "Enseignes fréquentes (1 tap)"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {suggestedMerchants.map((m) => {
                  const selected = title.trim().toLowerCase() === m.name.toLowerCase();
                  return (
                    <button
                      key={m.name}
                      type="button"
                      onClick={() => {
                        setTitle(m.name);
                        setManualCategory(m.category);
                      }}
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition active:scale-95 ${
                        selected
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                      }`}
                    >
                      <CategoryIcon category={m.category} className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
                      <span>{m.name}</span>
                      {m.country && (
                        <span className="text-[9px] font-bold opacity-55">{m.country}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(learnedFromHistory || detected) && kind === "expense" && !manualCategory && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-[12px] font-medium text-[var(--brand-strong)]">
              <Sparkles className="h-3.5 w-3.5" />
              {learnedFromHistory
                ? `Appris de vos habitudes : ${learnedFromHistory}`
                : `Catégorie détectée : ${detected!.label}`}
            </div>
          )}
        </div>

        {/* Sélecteur de compte avec logos officiels */}
        <div className="space-y-2">
          <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
            {kind === "transfer" ? "Depuis quel compte ?" : "Sur quel compte ?"}
          </label>
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {accounts.map((acc) => {
              const selected = (accountId || defaultMainAccount) === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setAccountId(acc.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-[18px] border px-3 py-2.5 text-left transition active:scale-[0.97] ${
                    selected
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] shadow-md"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                  }`}
                >
                  <BankLogo
                    institution={acc.institution}
                    name={acc.name}
                    role={acc.role}
                    color={acc.color}
                    size="sm"
                  />
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {acc.name}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                      {formatEur(acc.balance)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Compte destination si virement */}
        {kind === "transfer" && (
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Vers quel compte ?
            </label>
            <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {accounts
                .filter((a) => a.id !== accountId)
                .map((acc) => {
                  const selected = toAccountId === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setToAccountId(acc.id)}
                      className={`flex shrink-0 items-center gap-2.5 rounded-[18px] border px-3 py-2.5 text-left transition ${
                        selected
                          ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                      }`}
                    >
                      <BankLogo
                        institution={acc.institution}
                        name={acc.name}
                        role={acc.role}
                        color={acc.color}
                        size="sm"
                      />
                      <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                        {acc.name}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Grille tactile des catégories + création, édition et suppression */}
        {kind === "expense" && (
          <div className="apple-card space-y-2.5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Catégorie (modifiable ou personnalisée)
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setManagingCats((v) => !v);
                    setEditingCatKey(null);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                    managingCats
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Pencil className="h-3 w-3" /> {managingCats ? "Terminer" : "Gérer"}
                </button>
                <button
                  type="button"
                  onClick={() => setCreatingCat((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)]"
                >
                  <Plus className="h-3 w-3" /> Nouvelle
                </button>
              </div>
            </div>

            {creatingCat && (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex. Animaux, Bricolage, Sport..."
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  className="apple-input flex-1 px-3 py-2 text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newCatName.trim();
                    if (!clean) return;
                    updateCatPrefs((prev) => ({
                      ...prev,
                      added: prev.added.includes(clean) ? prev.added : [...prev.added, clean],
                      hidden: prev.hidden.filter((h) => h !== clean),
                    }));
                    setManualCategory(clean);
                    setNewCatName("");
                    setCreatingCat(false);
                  }}
                  className="apple-btn-primary rounded-[12px] px-3.5 py-2 text-[12px] font-semibold"
                >
                  Ajouter
                </button>
              </div>
            )}

            {managingCats && editingCatKey && (
              <div className="flex items-center gap-2 rounded-[14px] border border-[var(--brand)]/35 bg-[var(--brand-soft)]/50 p-2">
                <input
                  type="text"
                  value={editingCatLabel}
                  onChange={(e) => setEditingCatLabel(e.target.value)}
                  placeholder="Nouveau nom de catégorie"
                  className="apple-input flex-1 px-3 py-1.5 text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = editingCatLabel.trim();
                    if (!clean) return;
                    const oldName = catPrefs.renamed[editingCatKey] || editingCatKey;
                    updateCatPrefs((prev) => ({
                      ...prev,
                      renamed: { ...prev.renamed, [editingCatKey]: clean },
                    }));
                    if (manualCategory === oldName || activeCategory === oldName) {
                      setManualCategory(clean);
                    }
                    setEditingCatKey(null);
                    setEditingCatLabel("");
                  }}
                  aria-label="Valider le nouveau nom"
                  className="apple-btn-primary inline-flex h-8 items-center gap-1 rounded-[10px] px-3 text-[12px] font-semibold"
                >
                  <Check className="h-3.5 w-3.5" /> OK
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatKey(null);
                    setEditingCatLabel("");
                  }}
                  aria-label="Annuler le renommage"
                  className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {availableCategories.map((cat) => {
                const selected = activeCategory === cat.id;
                if (managingCats) {
                  return (
                    <div
                      key={cat.key}
                      className="flex items-center justify-between gap-1 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-control)] px-2.5 py-2 text-[12px] font-semibold text-[var(--text-primary)]"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <CategoryIcon category={cat.key} className="h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
                        <span className="truncate">{cat.id}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatKey(cat.key);
                            setEditingCatLabel(cat.id);
                          }}
                          aria-label={`Renommer ${cat.id}`}
                          className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--brand-strong)]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            updateCatPrefs((prev) => ({
                              ...prev,
                              added: prev.added.filter((a) => a !== cat.key),
                              hidden: prev.hidden.includes(cat.key)
                                ? prev.hidden
                                : [...prev.hidden, cat.key],
                            }));
                            if (manualCategory === cat.id) setManualCategory(null);
                          }}
                          aria-label={`Supprimer ${cat.id}`}
                          className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--red-soft)] hover:text-[var(--red)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </span>
                    </div>
                  );
                }
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setManualCategory(cat.id)}
                    className={`flex items-center gap-2 rounded-[14px] border px-3 py-2 text-left text-[12px] font-semibold transition active:scale-[0.97] ${
                      selected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <CategoryIcon category={cat.key} className="h-3.5 w-3.5 shrink-0 text-[var(--brand-strong)]" />
                    <span className="truncate">{cat.id}</span>
                  </button>
                );
              })}
            </div>

            {managingCats &&
              (catPrefs.hidden.length > 0 || Object.keys(catPrefs.renamed).length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    updateCatPrefs(() => ({ added: catPrefs.added, renamed: {}, hidden: [] }));
                    setEditingCatKey(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-strong)] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" /> Réinitialiser les catégories par défaut
                </button>
              )}
          </div>
        )}

        {/* Date Apple Picker */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
            <Calendar className="h-3.5 w-3.5" /> Date de l&apos;opération
          </label>
          <AppleDatePicker
            value={occurredOn}
            onChange={setOccurredOn}
            placeholder="Choisir une date"
          />
        </div>

        {/* Note / réflexion */}
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--text-secondary)]">
            <StickyNote className="h-3.5 w-3.5" /> Note ou réflexion (optionnel)
          </label>
          <textarea
            rows={2}
            placeholder="Ex. Plein avant déplacement, promo, détail utile..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
          />
        </div>

        {/* Options fiscales pliables pour garder la saisie mobile légère */}
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)]">
          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-secondary)]"
          >
            <span className="flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
              Options impôts & justificatif {taxCategory ? "• Actif" : "(optionnel)"}
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            />
          </button>

          {showAdvanced && (
            <div className="space-y-3 border-t border-[var(--border-subtle)] p-3.5">
              <div className="space-y-1">
                <label className="text-[12px] text-[var(--text-secondary)]">
                  Étiquette Tax-on-web
                </label>
                <AppleSelect
                  value={taxCategory}
                  onChange={setTaxCategory}
                  options={[
                    { value: "", label: "Aucune étiquette fiscale" },
                    ...TAX_CATEGORIES.map((tc) => ({
                      value: tc.code,
                      label: tc.label,
                      hint: tc.taxOnWebCode,
                    })),
                  ]}
                />
              </div>

              {taxCategory && (
                <div className="space-y-1">
                  <label className="text-[12px] text-[var(--text-secondary)]">
                    Référence du justificatif
                  </label>
                  <input
                    type="text"
                    placeholder="Ex. Facture_2026_04.pdf"
                    value={receiptLabel}
                    onChange={(e) => setReceiptLabel(e.target.value)}
                    className="apple-input w-full px-3.5 py-2.5 text-[14px]"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-[14px] border border-rose-500/35 bg-rose-500/12 px-3.5 py-2.5 text-[13px] font-medium text-rose-400">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="apple-btn-primary w-full rounded-[16px] py-3.5 text-[15px] font-semibold disabled:opacity-60"
        >
          {saving ? "Enregistrement..." : "Enregistrer l'opération"}
        </button>
      </form>
      )}
    </BottomSheet>
  );
}
