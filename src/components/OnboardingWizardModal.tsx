"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from "lucide-react";
import { formatEur, round2 } from "@/lib/budget";
import { parseAmount } from "@/lib/parse-amount";
import type { Account, Frequency, RecurringKind } from "@/lib/types";

interface OnboardingWizardModalProps {
  open: boolean;
  accounts: Account[];
  onClose: () => void;
  onCreateRecurring: (payload: {
    title: string;
    kind: RecurringKind;
    amount: number;
    frequency: Frequency;
    account_id: string | null;
    provision_account_id: string | null;
    provisioned_so_far: number;
    due_day: number;
    next_due_date: string | null;
    category: string;
    tax_category: string | null;
    notes: string;
  }) => Promise<boolean>;
}

export function OnboardingWizardModal({
  open,
  accounts,
  onClose,
  onCreateRecurring,
}: OnboardingWizardModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [incomeStr, setIncomeStr] = useState("2400");
  const [bills, setBills] = useState([
    { title: "Loyer / Crédit logement", amount: "850", dueDay: "1" },
    { title: "Énergie (électricité / gaz)", amount: "140", dueDay: "10" },
    { title: "Internet & Mobile", amount: "65", dueDay: "15" },
  ]);
  const [annualTitle, setAnnualTitle] = useState("Assurance auto / Eau");
  const [annualAmountStr, setAnnualAmountStr] = useState("600");
  const [saving, setSaving] = useState(false);

  const mainAcc = accounts.find((a) => a.role === "main") ?? accounts[0] ?? null;
  const savingsAcc = accounts.find((a) => a.role === "savings") ?? accounts[1] ?? null;

  const parseNum = (s: string) => {
    const n = parseAmount(s);
    return Number.isFinite(n) && n > 0 ? round2(n) : 0;
  };

  const preview = useMemo(() => {
    const income = parseNum(incomeStr);
    const fixedTotal = round2(bills.reduce((acc, b) => acc + parseNum(b.amount), 0));
    const annualAmt = parseNum(annualAmountStr);
    const smoothedMonthly = round2(annualAmt / 12);
    const trueAvailable = round2(Math.max(0, income - fixedTotal - smoothedMonthly));
    return { income, fixedTotal, annualAmt, smoothedMonthly, trueAvailable };
  }, [incomeStr, bills, annualAmountStr]);

  if (!open) return null;

  const handleFinish = async () => {
    setSaving(true);
    try {
      const income = parseNum(incomeStr);
      if (income > 0) {
        await onCreateRecurring({
          title: "Revenu mensuel net",
          kind: "income",
          amount: income,
          frequency: "monthly",
          account_id: mainAcc?.id ?? null,
          provision_account_id: null,
          provisioned_so_far: 0,
          due_day: 1,
          next_due_date: null,
          category: "Revenus",
          tax_category: null,
          notes: "Configuré lors de la mise en route rapide",
        });
      }

      for (const b of bills) {
        const amt = parseNum(b.amount);
        if (!b.title.trim() || amt <= 0) continue;
        await onCreateRecurring({
          title: b.title.trim(),
          kind: "fixed_bill",
          amount: amt,
          frequency: "monthly",
          account_id: mainAcc?.id ?? null,
          provision_account_id: null,
          provisioned_so_far: 0,
          due_day: Math.min(28, Math.max(1, Number(b.dueDay) || 5)),
          next_due_date: null,
          category: "Logement & Factures",
          tax_category: null,
          notes: "",
        });
      }

      const annualAmt = parseNum(annualAmountStr);
      if (annualTitle.trim() && annualAmt > 0) {
        const nextYearDate = new Date();
        nextYearDate.setMonth(nextYearDate.getMonth() + 6);
        const isoDue = nextYearDate.toISOString().slice(0, 10);
        await onCreateRecurring({
          title: annualTitle.trim(),
          kind: "smoothed_provision",
          amount: annualAmt,
          frequency: "annual",
          account_id: mainAcc?.id ?? null,
          provision_account_id: savingsAcc?.id ?? null,
          provisioned_so_far: 0,
          due_day: 15,
          next_due_date: isoDue,
          category: "Provisions annuelles",
          tax_category: null,
          notes: "Facture annuelle lissée sur 12 mois",
        });
      }

      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Mise en route rapide Ankora"
    >
      <div className="apple-sheet animate-sheet w-full max-w-lg rounded-[26px] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
              <Sparkles className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                Démarrage rapide · Étape {step} sur 3
              </p>
              <h2 className="text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
                {step === 1
                  ? "Quel est ton revenu mensuel net ?"
                  : step === 2
                    ? "Tes 3 plus grosses factures fixes"
                    : "1 grosse dépense annuelle à lisser"}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Passer l'assistant"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Barre de progression 3 étapes */}
        <div className="mt-4 grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className={`h-1.5 rounded-full transition-colors ${
                n <= step ? "bg-[var(--brand)]" : "bg-[var(--bg-control-strong)]"
              }`}
            />
          ))}
        </div>

        <div className="mt-5">
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                En moins d&apos;une minute, Ankora calcule ton{" "}
                <strong className="text-[var(--text-primary)]">vrai disponible du mois</strong>.
                Tu pourras tout ajuster ensuite librement.
              </p>
              <div className="apple-card p-4 text-center">
                <label
                  htmlFor="onb-income"
                  className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Revenu mensuel net (€)
                </label>
                <div className="mt-2 flex items-center justify-center gap-1.5">
                  <input
                    id="onb-income"
                    type="text"
                    inputMode="decimal"
                    value={incomeStr}
                    onChange={(e) => setIncomeStr(e.target.value)}
                    className="apple-input w-40 px-3 py-2 text-center text-[28px] font-bold tabular-nums"
                  />
                  <span className="text-[20px] font-semibold text-[var(--text-muted)]">€</span>
                </div>
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  {["1800", "2200", "2600", "3200", "4200"].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setIncomeStr(val)}
                      className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold tabular-nums transition ${
                        incomeStr === val
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-secondary)]"
                      }`}
                    >
                      {Number(val).toLocaleString("fr-FR")} €
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                Indique tes 3 principales charges mensuelles (laisse à 0 si non concerné).
              </p>
              {bills.map((b, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 items-center gap-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-2.5"
                >
                  <input
                    type="text"
                    aria-label={`Facture ${idx + 1}`}
                    value={b.title}
                    onChange={(e) =>
                      setBills((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item))
                      )
                    }
                    className="apple-input col-span-7 px-3 py-2 text-[13px]"
                  />
                  <div className="relative col-span-5">
                    <input
                      type="text"
                      inputMode="decimal"
                      aria-label={`Montant facture ${idx + 1}`}
                      value={b.amount}
                      onChange={(e) =>
                        setBills((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, amount: e.target.value } : item
                          )
                        )
                      }
                      className="apple-input w-full py-2 pl-3 pr-7 text-right text-[13.5px] font-semibold tabular-nums"
                    />
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[12px] text-[var(--text-muted)]">
                      €
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
                Ajoute une grosse dépense annuelle (assurance auto, eau, impôts, entretien…) :
                Ankora la divise par 12 pour éviter les mauvaises surprises.
              </p>
              <div className="grid grid-cols-12 gap-2 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
                <input
                  type="text"
                  aria-label="Nom de la facture annuelle"
                  value={annualTitle}
                  onChange={(e) => setAnnualTitle(e.target.value)}
                  className="apple-input col-span-7 px-3 py-2 text-[13px]"
                />
                <div className="relative col-span-5">
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label="Montant annuel"
                    value={annualAmountStr}
                    onChange={(e) => setAnnualAmountStr(e.target.value)}
                    className="apple-input w-full py-2 pl-3 pr-10 text-right text-[13.5px] font-semibold tabular-nums"
                  />
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[var(--text-muted)]">
                    €/an
                  </span>
                </div>
              </div>

              {/* Aperçu instantané du Vrai Disponible */}
              <div className="rounded-[18px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] p-4 tabular-nums">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                  Aperçu de ton vrai disponible mensuel
                </p>
                <p className="display-figure mt-1 text-[30px] font-bold text-[var(--text-primary)]">
                  {formatEur(preview.trueAvailable)}
                </p>
                <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                  Revenus {formatEur(preview.income)} − Fixes {formatEur(preview.fixedTotal)} −
                  Lissage {formatEur(preview.smoothedMonthly)}/mois
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center justify-between gap-2">
          {step === 1 ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-3 py-2 text-[12.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Passer
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2 text-[12.5px] font-semibold text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Retour
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[13.5px] font-semibold"
            >
              Continuer <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleFinish}
              className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[13.5px] font-semibold disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? "Création..." : "Afficher mon vrai disponible"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
