"use client";

import { useMemo, useState } from "react";
import {
  Landmark,
  SlidersHorizontal,
  CheckCircle2,
  Plus,
  Download,
  Printer,
  Trash2,
  FileText,
  Sparkles,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { formatEur, formatShortDate, round2, TAX_CATEGORIES } from "@/lib/budget";
import type { BootstrapPayload, Commitment, CommitmentType } from "@/lib/types";

interface CommitmentsAndTaxesTabProps {
  data: BootstrapPayload;
  onPayInstallment: (id: string, amount?: number) => Promise<void>;
  onRenegotiate: (payload: {
    id: string;
    remaining_balance: number;
    review_date: string | null;
    notes: string;
    phases: {
      label: string;
      monthly_amount: number;
      months_count: number;
      months_paid: number;
      start_date: string | null;
      is_balloon_balance: boolean;
    }[];
  }) => Promise<void>;
  onCreateCommitment: (payload: {
    title: string;
    creditor: string;
    commitment_type: CommitmentType;
    total_initial: number;
    remaining_balance: number;
    account_id: string | null;
    tax_category: string | null;
    renegotiable: boolean;
    review_date: string | null;
    notes: string;
    phases: {
      label: string;
      monthly_amount: number;
      months_count: number;
      months_paid: number;
      start_date: string | null;
      is_balloon_balance: boolean;
    }[];
  }) => Promise<void>;
  onDeleteCommitment: (id: string) => Promise<void>;
}

export function CommitmentsAndTaxesTab({
  data,
  onPayInstallment,
  onRenegotiate,
  onCreateCommitment,
  onDeleteCommitment,
}: CommitmentsAndTaxesTabProps) {
  const [section, setSection] = useState<"commitments" | "taxes">("commitments");
  const [taxYear, setTaxYear] = useState(new Date().getFullYear());

  // Renégociation SPF / Engagement
  const [renegTarget, setRenegTarget] = useState<Commitment | null>(null);
  const [renegRemaining, setRenegRemaining] = useState("");
  const [renegMonthly, setRenegMonthly] = useState("220");
  const [renegMonths, setRenegMonths] = useState("6");
  const [renegReviewDate, setRenegReviewDate] = useState("");
  const [renegNotes, setRenegNotes] = useState("");
  const [savingReneg, setSavingReneg] = useState(false);

  // Nouvel engagement
  const [createOpen, setCreateOpen] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cCreditor, setCCreditor] = useState("SPF Finances Belgique");
  const [cType, setCType] = useState<CommitmentType>("tax_plan");
  const [cTotal, setCTotal] = useState("");
  const [cMonthly, setCMonthly] = useState("220");
  const [cMonths, setCMonths] = useState("6");
  const [cReviewDate, setCReviewDate] = useState("");
  const [cNotes, setCNotes] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  const openRenegotiate = (com: Commitment) => {
    setRenegTarget(com);
    setRenegRemaining(String(com.remaining_balance));
    const first = com.phases[0];
    setRenegMonthly(String(first?.monthly_amount ?? 220));
    setRenegMonths(String(first?.months_count ?? 6));
    setRenegReviewDate(com.review_date ?? "");
    setRenegNotes(com.notes);
  };

  const renegBalloonPreview = useMemo(() => {
    const rem = Number(renegRemaining.replace(",", ".")) || 0;
    const m = Number(renegMonthly.replace(",", ".")) || 0;
    const cnt = Number(renegMonths) || 0;
    return round2(Math.max(0, rem - m * cnt));
  }, [renegRemaining, renegMonthly, renegMonths]);

  const handleSaveRenegotiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renegTarget) return;
    const rem = Number(renegRemaining.replace(",", "."));
    const monthly = Number(renegMonthly.replace(",", "."));
    const months = Math.max(1, Number(renegMonths) || 1);
    if (!Number.isFinite(rem) || !Number.isFinite(monthly)) return;

    const phases: {
      label: string;
      monthly_amount: number;
      months_count: number;
      months_paid: number;
      start_date: string | null;
      is_balloon_balance: boolean;
    }[] = [
      {
        label: `Nouvel accord (${months} mois)`,
        monthly_amount: monthly,
        months_count: months,
        months_paid: 0,
        start_date: new Date().toISOString().slice(0, 10),
        is_balloon_balance: false,
      },
    ];

    const balloon = round2(Math.max(0, rem - monthly * months));
    if (balloon > 0.5) {
      phases.push({
        label: "Solde restant (renégociable)",
        monthly_amount: balloon,
        months_count: 1,
        months_paid: 0,
        start_date: renegReviewDate || null,
        is_balloon_balance: true,
      });
    }

    setSavingReneg(true);
    try {
      await onRenegotiate({
        id: renegTarget.id,
        remaining_balance: rem,
        review_date: renegReviewDate || null,
        notes: renegNotes.trim(),
        phases,
      });
      setRenegTarget(null);
    } finally {
      setSavingReneg(false);
    }
  };

  const handleCreateCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(cTotal.replace(",", "."));
    const monthly = Number(cMonthly.replace(",", "."));
    const months = Math.max(1, Number(cMonths) || 1);
    if (!cTitle.trim() || !Number.isFinite(total) || total <= 0) return;

    const phases: {
      label: string;
      monthly_amount: number;
      months_count: number;
      months_paid: number;
      start_date: string | null;
      is_balloon_balance: boolean;
    }[] = [
      {
        label: `Mensualités convenues (${months} mois)`,
        monthly_amount: monthly,
        months_count: months,
        months_paid: 0,
        start_date: new Date().toISOString().slice(0, 10),
        is_balloon_balance: false,
      },
    ];
    const balloon = round2(Math.max(0, total - monthly * months));
    if (balloon > 0.5) {
      phases.push({
        label: "Solde final (renégociable)",
        monthly_amount: balloon,
        months_count: 1,
        months_paid: 0,
        start_date: cReviewDate || null,
        is_balloon_balance: true,
      });
    }

    setSavingNew(true);
    try {
      await onCreateCommitment({
        title: cTitle.trim(),
        creditor: cCreditor.trim() || "Créancier",
        commitment_type: cType,
        total_initial: total,
        remaining_balance: total,
        account_id: data.accounts.find((a) => a.role === "main")?.id ?? null,
        tax_category: cType === "tax_plan" ? "impots_versements" : null,
        renegotiable: true,
        review_date: cReviewDate || null,
        notes: cNotes.trim(),
        phases,
      });
      setCTitle("");
      setCTotal("");
      setCNotes("");
      setCreateOpen(false);
    } finally {
      setSavingNew(false);
    }
  };

  // Données fiscales Belgique (Tax-on-web)
  const taxData = useMemo(() => {
    const yearTxs = data.transactions.filter((t) => t.tax_category && t.tax_year === taxYear);
    const byCat = TAX_CATEGORIES.map((meta) => {
      const items = yearTxs.filter((t) => t.tax_category === meta.code);
      const total = round2(items.reduce((s, t) => s + t.amount, 0));
      return { meta, items, total };
    });
    const grandTotal = round2(byCat.reduce((s, c) => s + c.total, 0));
    return { byCat, yearTxs, grandTotal };
  }, [data.transactions, taxYear]);

  const exportTaxCsv = () => {
    const header = "Date;Catégorie Tax-on-web;Code;Libellé;Montant (EUR);Justificatif;Note";
    const rows = taxData.yearTxs.map((tx) => {
      const meta = TAX_CATEGORIES.find((c) => c.code === tx.tax_category);
      return [
        tx.occurred_on,
        meta?.label ?? tx.tax_category ?? "",
        meta?.taxOnWebCode ?? "",
        tx.title.replace(/;/g, ","),
        tx.amount.toFixed(2).replace(".", ","),
        tx.receipt_label ?? "",
        tx.notes.replace(/;/g, ","),
      ].join(";");
    });
    const blob = new Blob(["\uFEFF" + [header, ...rows].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ankora_Impots_Belgique_${taxYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* Segmented Control */}
      <div className="grid grid-cols-2 rounded-[14px] bg-[var(--bg-control)] p-1 text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => setSection("commitments")}
          className={`rounded-[11px] py-2 transition ${
            section === "commitments"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Engagements & SPF
        </button>
        <button
          type="button"
          onClick={() => setSection("taxes")}
          className={`rounded-[11px] py-2 transition ${
            section === "taxes"
              ? "bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)]"
          }`}
        >
          Impôts (Tax-on-web)
        </button>
      </div>

      {section === "commitments" ? (
        <>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gold)]">
                Total restant dû
              </p>
              <p className="text-[28px] font-bold tabular-nums">
                {formatEur(
                  data.commitments
                    .filter((c) => c.status === "active")
                    .reduce((s, c) => s + c.remaining_balance, 0)
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2 text-[13px] font-semibold text-white transition active:scale-95"
            >
              <Plus className="h-4 w-4" /> Engagement
            </button>
          </div>

          <div className="space-y-3.5">
            {data.commitments.map((com) => {
              const paidSoFar = round2(Math.max(0, com.total_initial - com.remaining_balance));
              const progressPct = Math.min(
                100,
                Math.round((paidSoFar / Math.max(1, com.total_initial)) * 100)
              );

              return (
                <section key={com.id} className="apple-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[var(--gold-soft)] text-[var(--gold)]">
                        <Landmark className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-[16px] font-semibold">{com.title}</h3>
                        <p className="text-[12px] text-[var(--text-secondary)]">{com.creditor}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCommitment(com.id)}
                      aria-label="Supprimer"
                      className="p-1.5 text-[var(--text-muted)] hover:text-[var(--red)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Solde & barre de progression */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between tabular-nums">
                      <span className="text-[24px] font-bold text-[var(--gold)]">
                        {formatEur(com.remaining_balance)}
                      </span>
                      <span className="text-[12px] text-[var(--text-secondary)]">
                        Payé : {formatEur(paidSoFar)} / {formatEur(com.total_initial)} ({progressPct} %)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className="h-full rounded-full bg-[var(--gold)]"
                      />
                    </div>
                  </div>

                  {/* Timeline des paliers (ex. 220 €/mois x 6 mois + solde final renégociable) */}
                  <div className="mt-4 space-y-2">
                    {com.phases.map((p) => (
                      <div
                        key={p.id}
                        className={`rounded-[14px] border px-3.5 py-2.5 ${
                          p.is_balloon_balance
                            ? "border-[var(--gold)]/30 bg-[var(--gold-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[13px]">
                          <span className="font-semibold">{p.label}</span>
                          <span className="font-bold tabular-nums">
                            {p.is_balloon_balance
                              ? formatEur(p.monthly_amount)
                              : `${formatEur(p.monthly_amount)} / mois`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                          {p.is_balloon_balance
                            ? `Échéance prévue : ${formatShortDate(p.start_date)} — modifiable avant échéance`
                            : `${p.months_paid} / ${p.months_count} mensualités payées`}
                        </p>
                      </div>
                    ))}
                  </div>

                  {com.notes && (
                    <p className="mt-3 text-[12px] text-[var(--text-secondary)]">{com.notes}</p>
                  )}

                  {/* Actions 1 tap */}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={com.remaining_balance <= 0}
                      onClick={() => onPayInstallment(com.id)}
                      className="flex items-center justify-center gap-1.5 rounded-[12px] bg-[var(--brand-soft)] py-2.5 text-[13px] font-semibold text-[var(--brand-strong)] transition active:scale-[0.98] disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Payer 1 mensualité
                    </button>
                    <button
                      type="button"
                      onClick={() => openRenegotiate(com)}
                      className="flex items-center justify-center gap-1.5 rounded-[12px] bg-[var(--bg-control)] py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
                    >
                      <SlidersHorizontal className="h-4 w-4" /> Renégocier / Ajuster
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      ) : (
        /* ESPACE IMPÔTS BELGIQUE / TAX-ON-WEB */
        <div className="space-y-4">
          <section className="apple-card p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                  Préparation Tax-on-web · Belgique
                </p>
                <p className="mt-1 text-[30px] font-bold tabular-nums">
                  {formatEur(taxData.grandTotal)}
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                  Total des éléments fiscaux suivis sur {taxYear} ({taxData.yearTxs.length} pièces)
                </p>
              </div>
              <div className="w-36 shrink-0">
                <AppleSelect
                  value={String(taxYear)}
                  onChange={(v) => setTaxYear(Number(v))}
                  compact
                  floating
                  options={[2027, 2026, 2025].map((y) => ({
                    value: String(y),
                    label: `Revenus ${y}`,
                  }))}
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={exportTaxCsv}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[var(--brand)] py-2.5 text-[13px] font-semibold text-white transition active:scale-[0.98]"
              >
                <Download className="h-4 w-4" /> Exporter CSV
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center justify-center gap-1.5 rounded-[12px] bg-[var(--bg-control)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
              >
                <Printer className="h-4 w-4" /> PDF
              </button>
            </div>
          </section>

          <div className="space-y-2.5">
            {taxData.byCat.map(({ meta, items, total }) => {
              const pctCeiling = meta.ceiling
                ? Math.min(100, Math.round((total / meta.ceiling) * 100))
                : null;
              return (
                <div key={meta.code} className="apple-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold">{meta.label}</p>
                      <p className="text-[11px] font-medium text-[var(--brand-strong)]">
                        {meta.taxOnWebCode}
                      </p>
                    </div>
                    <span className="text-[16px] font-bold tabular-nums">{formatEur(total)}</span>
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--text-secondary)]">{meta.hint}</p>

                  {pctCeiling !== null && meta.ceiling && (
                    <div className="mt-2.5">
                      <div className="mb-1 flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>Progression vers le plafond</span>
                        <span>
                          {pctCeiling} % ({formatEur(meta.ceiling)})
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                        <div
                          style={{ width: `${pctCeiling}%` }}
                          className="h-full rounded-full bg-[var(--brand)]"
                        />
                      </div>
                    </div>
                  )}

                  {items.length > 0 && (
                    <div className="mt-3 space-y-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                      {items.map((tx) => (
                        <div key={tx.id} className="flex items-center justify-between text-[12px]">
                          <div className="flex items-center gap-1.5 truncate">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                            <span className="truncate">{tx.title}</span>
                            {tx.receipt_label && (
                              <span className="rounded bg-[var(--bg-control)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                                {tx.receipt_label}
                              </span>
                            )}
                          </div>
                          <span className="ml-2 shrink-0 font-medium tabular-nums">
                            {formatEur(tx.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BottomSheet Renégociation d'un engagement (ex. SPF Finances au bout des 6 mois) */}
      <BottomSheet
        open={Boolean(renegTarget)}
        onClose={() => setRenegTarget(null)}
        title="Renégocier / Ajuster le plan"
        subtitle={renegTarget ? `${renegTarget.title} — ${renegTarget.creditor}` : ""}
      >
        <form onSubmit={handleSaveRenegotiate} className="space-y-4">
          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">
              Solde total restant à répartir (€)
            </label>
            <input
              type="text"
              inputMode="decimal"
              required
              value={renegRemaining}
              onChange={(e) => setRenegRemaining(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[16px] font-semibold tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">
                Nouvelle mensualité (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={renegMonthly}
                onChange={(e) => setRenegMonthly(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Nombre de mois</label>
              <input
                type="number"
                min={1}
                max={120}
                required
                value={renegMonths}
                onChange={(e) => setRenegMonths(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--gold-soft)] px-3.5 py-2.5 text-[13px] text-[var(--gold)]">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {renegBalloonPreview > 0
                ? `Après ${renegMonths} mois, il restera un solde renégociable de ${formatEur(renegBalloonPreview)}.`
                : "Ce nouveau plan solde l'intégralité de votre engagement !"}
            </span>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">
              Date de prochaine révision (rappel)
            </label>
            <AppleDatePicker
              value={renegReviewDate}
              onChange={setRenegReviewDate}
              placeholder="Choisir une date de révision"
              allowClear
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Note / référence dossier</label>
            <textarea
              rows={2}
              value={renegNotes}
              onChange={(e) => setRenegNotes(e.target.value)}
              className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingReneg}
            className="w-full rounded-[14px] bg-[var(--brand)] py-3.5 text-[15px] font-semibold text-white"
          >
            {savingReneg ? "Mise à jour..." : "Enregistrer le nouvel accord"}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet Nouvel engagement */}
      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvel engagement ou crédit"
        subtitle="Plan SPF Finances, crédit ou paiement échelonné"
      >
        <form onSubmit={handleCreateCommitment} className="space-y-4">
          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Intitulé</label>
            <input
              type="text"
              required
              placeholder="Ex. Plan apurement SPF, Crédit travaux..."
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Organisme</label>
              <input
                type="text"
                value={cCreditor}
                onChange={(e) => setCCreditor(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Type</label>
              <AppleSelect
                value={cType}
                onChange={(v) => setCType(v as CommitmentType)}
                options={[
                  { value: "tax_plan", label: "Plan fiscal / SPF Finances" },
                  { value: "loan", label: "Crédit bancaire" },
                  { value: "installment", label: "Paiement échelonné" },
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Total dû (€)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                placeholder="4820"
                value={cTotal}
                onChange={(e) => setCTotal(e.target.value)}
                className="apple-input w-full px-3 py-2.5 text-[14px] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Mensualité (€)</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={cMonthly}
                onChange={(e) => setCMonthly(e.target.value)}
                className="apple-input w-full px-3 py-2.5 text-[14px] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[12px] text-[var(--text-secondary)]">Durée (mois)</label>
              <input
                type="number"
                min={1}
                value={cMonths}
                onChange={(e) => setCMonths(e.target.value)}
                className="apple-input w-full px-3 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">
              Date de révision (si solde restant)
            </label>
            <AppleDatePicker
              value={cReviewDate}
              onChange={setCReviewDate}
              placeholder="Choisir une date de révision"
              allowClear
            />
          </div>

          <div className="space-y-1">
            <label className="text-[12px] text-[var(--text-secondary)]">Notes</label>
            <input
              type="text"
              placeholder="Communication structurée, accord..."
              value={cNotes}
              onChange={(e) => setCNotes(e.target.value)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            />
          </div>

          <button
            type="submit"
            disabled={savingNew}
            className="w-full rounded-[14px] bg-[var(--brand)] py-3.5 text-[15px] font-semibold text-white"
          >
            {savingNew ? "Création..." : "Créer cet engagement"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
