"use client";

import { useMemo, useState } from "react";
import { Sparkles, Calendar, StickyNote, Receipt, ArrowLeftRight } from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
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
  const [saving, setSaving] = useState(false);

  const detected = useMemo(() => detectSmartCategory(`${title} ${notes}`), [title, notes]);
  const activeCategory =
    manualCategory ??
    detected?.id ??
    (kind === "income" ? "Revenus" : kind === "transfer" ? "Virement interne" : "Vie courante");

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
      subtitle="Catégorisation intelligente, compte, date et note"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Apple Segmented Control */}
        <div className="grid grid-cols-3 rounded-[14px] bg-[var(--bg-control)] p-1 text-[13px] font-medium">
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
              className={`rounded-[11px] py-2 transition ${
                kind === item.id
                  ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Montant style Apple Cash */}
        <div className="rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-4 text-center">
          <label className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
            Montant (€)
          </label>
          <input
            type="text"
            inputMode="decimal"
            placeholder="0,00"
            value={amountStr}
            onChange={(e) => setAmountStr(e.target.value)}
            required
            className="mt-1 w-full bg-transparent text-center text-[36px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums placeholder:text-[var(--text-muted)] focus:outline-none"
          />
        </div>

        {/* Libellé + auto-détection intelligente */}
        <div className="space-y-1.5">
          <label className="text-[12px] font-medium text-[var(--text-secondary)]">
            Magasin, motif ou libellé
          </label>
          <input
            type="text"
            placeholder="Ex. Colruyt, TotalEnergies essence, Pharmacie..."
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (manualCategory === null) {
                // laisse la détection intelligente agir
              }
            }}
            required
            className="apple-input w-full px-3.5 py-3 text-[15px]"
          />
          {detected && kind === "expense" && !manualCategory && (
            <div className="flex items-center gap-1.5 text-[12px] text-[var(--brand-strong)]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                Catégorie détectée automatiquement : {detected.emoji} {detected.label}
              </span>
            </div>
          )}
        </div>

        {/* Choix du compte (pills tactiles) */}
        <div className="space-y-2">
          <label className="text-[12px] font-medium text-[var(--text-secondary)]">
            {kind === "transfer" ? "Compte source" : "Compte utilisé"}
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {accounts.map((acc) => {
              const selected = (accountId || defaultMainAccount) === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setAccountId(acc.id)}
                  className={`flex shrink-0 flex-col items-start rounded-[16px] border px-3.5 py-2.5 text-left transition active:scale-[0.98] ${
                    selected
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-card)]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: acc.color }}
                    />
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {acc.name}
                    </span>
                  </div>
                  <span className="mt-0.5 text-[11px] text-[var(--text-secondary)] tabular-nums">
                    {formatEur(acc.balance)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Compte destination si virement */}
        {kind === "transfer" && (
          <div className="space-y-2">
            <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
              <ArrowLeftRight className="h-3.5 w-3.5" /> Compte de destination
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {accounts
                .filter((a) => a.id !== accountId)
                .map((acc) => {
                  const selected = toAccountId === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setToAccountId(acc.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-[14px] border px-3.5 py-2 text-[13px] font-medium transition ${
                        selected
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: acc.color }}
                      />
                      {acc.name}
                    </button>
                  );
                })}
            </div>
          </div>
        )}

        {/* Catégories intelligentes */}
        {kind === "expense" && (
          <div className="space-y-2">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Catégorie
            </label>
            <div className="flex flex-wrap gap-1.5">
              {SMART_CATEGORIES.map((cat) => {
                const selected = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setManualCategory(cat.id)}
                    className={`rounded-full border px-3 py-1.5 text-[12px] font-medium transition active:scale-95 ${
                      selected
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {cat.emoji} {cat.id}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Date + Étiquette fiscale (composants Apple 100 % sombres) */}
        <div className="space-y-3">
          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
              <Calendar className="h-3.5 w-3.5" /> Date de l&apos;opération
            </label>
            <AppleDatePicker
              value={occurredOn}
              onChange={setOccurredOn}
              placeholder="Choisir une date"
            />
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
              <Receipt className="h-3.5 w-3.5" /> Étiquette impôts (optionnel)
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
        </div>

        <div className="space-y-1">
          <label className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)]">
            <StickyNote className="h-3.5 w-3.5" /> Note ou réflexion (optionnel)
          </label>
          <textarea
            rows={2}
            placeholder="Ex. Plein avant déplacement pro, promo magasin, justificatif gardé..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
          />
        </div>

        {taxCategory && (
          <div className="space-y-1">
            <label className="text-[12px] font-medium text-[var(--text-secondary)]">
              Référence du justificatif (pour Tax-on-web)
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

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-[16px] bg-[var(--brand)] py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-teal-500/20 transition active:scale-[0.98] disabled:opacity-60"
        >
          {saving ? "Enregistrement..." : "Enregistrer l'opération"}
        </button>
      </form>
    </BottomSheet>
  );
}
