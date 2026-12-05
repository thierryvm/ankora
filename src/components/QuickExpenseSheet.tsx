"use client";

import { useMemo, useState } from "react";
import { Sparkles, Calendar, StickyNote, Receipt, ArrowLeftRight, ChevronDown } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { BankLogo } from "./BankLogos";
import { formatEur, TAX_CATEGORIES } from "@/lib/budget";
import { detectSmartCategory, SMART_CATEGORIES } from "@/lib/smart-categories";
import type { Account, TransactionKind } from "@/lib/types";

interface QuickExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  accounts: Account[];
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
  }) => Promise<void>;
}

const QUICK_AMOUNTS = [10, 20, 50, 100];

export function QuickExpenseSheet({ open, onClose, accounts, onSubmit }: QuickExpenseSheetProps) {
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
  const [amountStr, setAmountStr] = useState("");
  const [title, setTitle] = useState("");
  const [accountId, setAccountId] = useState(defaultExpenseAccount);
  const [toAccountId, setToAccountId] = useState(defaultSavingsAccount);
  const [manualCategory, setManualCategory] = useState<string | null>(null);
  const [occurredOn, setOccurredOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [taxCategory, setTaxCategory] = useState<string>("");
  const [receiptLabel, setReceiptLabel] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);

  const detected = useMemo(() => detectSmartCategory(`${title} ${notes}`), [title, notes]);
  const activeCategory =
    manualCategory ??
    detected?.id ??
    (kind === "income" ? "Revenus" : kind === "transfer" ? "Virement interne" : "Vie courante");

  const addQuickAmount = (delta: number) => {
    const current = Number(amountStr.replace(",", ".")) || 0;
    const next = Math.round((current + delta) * 100) / 100;
    setAmountStr(String(next).replace(".", ","));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amountStr.replace(",", "."));
    if (!title.trim() || !Number.isFinite(numeric) || numeric <= 0) return;

    setSaving(true);
    try {
      await onSubmit({
        title: title.trim(),
        amount: numeric,
        kind,
        account_id: accountId || defaultMainAccount || null,
        to_account_id: kind === "transfer" ? toAccountId || null : null,
        category: activeCategory,
        tax_category: taxCategory || detected?.defaultTaxCategory || null,
        receipt_label: receiptLabel.trim() || null,
        occurred_on: occurredOn,
        notes: notes.trim(),
      });
      setAmountStr("");
      setTitle("");
      setManualCategory(null);
      setNotes("");
      setTaxCategory("");
      setReceiptLabel("");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Nouvelle opération"
      subtitle="Saisie mobile rapide avec catégorisation intelligente"
    >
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
        <div className="apple-hero p-4 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            {kind === "expense"
              ? "Montant dépensé"
              : kind === "income"
                ? "Montant reçu"
                : "Montant à transférer"}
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

        {/* Libellé + auto-détection intelligente */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
            Magasin, motif ou libellé
          </label>
          <input
            type="text"
            placeholder="Ex. Colruyt, TotalEnergies essence, Pharmacie..."
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="apple-input w-full px-4 py-3 text-[15px]"
          />
          {detected && kind === "expense" && !manualCategory && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-soft)] px-3 py-1 text-[12px] font-medium text-[var(--brand-strong)]">
              <Sparkles className="h-3.5 w-3.5" />
              Catégorie détectée : {detected.emoji} {detected.label}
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

        {/* Grille tactile des catégories (dépenses) */}
        {kind === "expense" && (
          <div className="space-y-2">
            <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
              Catégorie
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {SMART_CATEGORIES.map((cat) => {
                const selected = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setManualCategory(cat.id)}
                    className={`flex items-center gap-2 rounded-[14px] border px-3 py-2 text-left text-[12px] font-semibold transition active:scale-[0.97] ${
                      selected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="text-[15px]">{cat.emoji}</span>
                    <span className="truncate">{cat.id}</span>
                  </button>
                );
              })}
            </div>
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

        <button
          type="submit"
          disabled={saving}
          className="apple-btn-primary w-full rounded-[16px] py-3.5 text-[15px] font-semibold disabled:opacity-60"
        >
          {saving ? "Enregistrement..." : "Enregistrer l'opération"}
        </button>
      </form>
    </BottomSheet>
  );
}
