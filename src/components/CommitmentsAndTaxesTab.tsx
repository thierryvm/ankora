"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Landmark,
  SlidersHorizontal,
  CheckCircle2,
  Plus,
  Minus,
  Pencil,
  RotateCcw,
  Download,
  Printer,
  FileText,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  AlertTriangle,
  BookOpen,
  ChevronDown,
  FileSearch,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { ConfirmDeleteButton } from "./ConfirmDeleteButton";
import { LoansCard } from "./LoansCard";
import { TaxDeclarationAuditorModal } from "./TaxDeclarationAuditorModal";
import { AppleSelect } from "./AppleSelect";
import { AppleDatePicker } from "./AppleDatePicker";
import { AppleNumberStepper } from "./AppleStepperPicker";
import {
  buildCommitmentSchedule,
  estimateTaxCategoryBenefit,
  formatEur,
  formatShortDate,
  getAlimonyDeductibleRate,
  round2,
  TAX_CATEGORIES,
} from "@/lib/budget";
import { buildTaxSummaryPdf } from "@/lib/tax-pdf";
import { parseAmount, reportInvalidAmount } from "@/lib/parse-amount";
import type { BootstrapPayload, Commitment, CommitmentType } from "@/lib/types";

export interface UndoInstallmentMeta {
  commitmentId: string;
  title: string;
  paidAmount: number;
  createdTransactionId: string | null;
}

interface CommitmentsAndTaxesTabProps {
  data: BootstrapPayload;
  onPayInstallment: (id: string, amount?: number) => Promise<UndoInstallmentMeta | null>;
  onUnpayInstallment: (payload: {
    id: string;
    payment_amount?: number;
    undo_transaction_id?: string | null;
  }) => Promise<void>;
  onUpdateCommitment: (payload: {
    id: string;
    title: string;
    creditor: string;
    total_initial: number;
    remaining_balance: number;
    review_date: string | null;
    notes: string;
  }) => Promise<boolean>;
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
  }) => Promise<boolean>;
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
  }) => Promise<boolean>;
  onDeleteCommitment: (id: string) => Promise<void>;
  onOpenQuickExpense: () => void;
  onOpenBills: () => void;
}

const MONTH_NAMES_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

function formatLongDateFr(isoDate: string | null | undefined): string {
  if (!isoDate) return "Non définie";
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return formatShortDate(isoDate);
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${day} ${MONTH_NAMES_FR[monthIdx] ?? ""} ${year}`;
}

function formatYearMonthFr(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  const name = MONTH_NAMES_FR[m - 1] ?? "";
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

export function CommitmentsAndTaxesTab({
  data,
  onPayInstallment,
  onUnpayInstallment,
  onUpdateCommitment,
  onRenegotiate,
  onCreateCommitment,
  onDeleteCommitment,
  onOpenQuickExpense,
  onOpenBills,
}: CommitmentsAndTaxesTabProps) {
  const [section, setSection] = useState<"commitments" | "taxes">("commitments");
  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem("ankora_commitments_section_v1");
      if (saved === "commitments" || saved === "taxes") {
        setSection(saved);
      }
    } catch {
      // Ignore
    }
  }, []);
  const handleSectionChange = (next: "commitments" | "taxes") => {
    setSection(next);
    try {
      window.sessionStorage.setItem("ankora_commitments_section_v1", next);
    } catch {
      // Ignore
    }
  };
  const [taxYear, setTaxYear] = useState(new Date().getFullYear());
  const [pdfFeedback, setPdfFeedback] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [auditorOpen, setAuditorOpen] = useState(false);
  const [undoBanner, setUndoBanner] = useState<UndoInstallmentMeta | null>(null);

  // Édition rapide d'un engagement
  const [editTarget, setEditTarget] = useState<Commitment | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCreditor, setEditCreditor] = useState("");
  const [editInitial, setEditInitial] = useState("");
  const [editRemaining, setEditRemaining] = useState("");
  const [editReviewDate, setEditReviewDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  // Renégociation SPF / Engagement
  const [renegTarget, setRenegTarget] = useState<Commitment | null>(null);
  const [renegRemaining, setRenegRemaining] = useState("");
  const [renegMonthly, setRenegMonthly] = useState("100");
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
  const [cMonthly, setCMonthly] = useState("100");
  const [cMonths, setCMonths] = useState("6");
  const [cReviewDate, setCReviewDate] = useState("");
  const [cNotes, setCNotes] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  const openEdit = (com: Commitment) => {
    setUndoBanner(null);
    setEditTarget(com);
    setEditTitle(com.title);
    setEditCreditor(com.creditor);
    setEditInitial(String(com.total_initial));
    setEditRemaining(String(com.remaining_balance));
    setEditReviewDate(com.review_date ?? "");
    setEditNotes(com.notes);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const init = parseAmount(editInitial);
    const rem = parseAmount(editRemaining);
    if (!editTitle.trim()) return;
    if (!(init >= 0)) return reportInvalidAmount(e.currentTarget as HTMLFormElement, editInitial);
    if (!(rem >= 0)) return reportInvalidAmount(e.currentTarget as HTMLFormElement, editRemaining);
    setSavingEdit(true);
    try {
      const saved = await onUpdateCommitment({
        id: editTarget.id,
        title: editTitle.trim(),
        creditor: editCreditor.trim() || "Organisme",
        total_initial: Math.max(0, init),
        remaining_balance: Math.max(0, rem),
        review_date: editReviewDate || null,
        notes: editNotes.trim(),
      });
      if (saved) setEditTarget(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const openRenegotiate = (com: Commitment) => {
    setUndoBanner(null);
    setRenegTarget(com);
    setRenegRemaining(String(com.remaining_balance));
    const first = com.phases[0];
    setRenegMonthly(String(first?.monthly_amount ?? 100));
    setRenegMonths(String(first?.months_count ?? 6));
    setRenegReviewDate(com.review_date ?? "");
    setRenegNotes(com.notes);
  };

  const renegBalloonPreview = useMemo(() => {
    const rem = parseAmount(renegRemaining) || 0;
    const m = parseAmount(renegMonthly) || 0;
    const cnt = Number(renegMonths) || 0;
    return round2(Math.max(0, rem - m * cnt));
  }, [renegRemaining, renegMonthly, renegMonths]);

  const handlePayWithUndo = async (id: string) => {
    const meta = await onPayInstallment(id);
    if (meta) setUndoBanner(meta);
  };

  const handleUndoNow = async () => {
    if (!undoBanner) return;
    const copy = undoBanner;
    setUndoBanner(null);
    await onUnpayInstallment({
      id: copy.commitmentId,
      payment_amount: copy.paidAmount,
      undo_transaction_id: copy.createdTransactionId,
    });
  };

  const handleSaveRenegotiate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renegTarget) return;
    const rem = parseAmount(renegRemaining);
    const monthly = parseAmount(renegMonthly);
    const months = Math.max(1, Number(renegMonths) || 1);
    const form = e.currentTarget as HTMLFormElement;
    if (!(rem >= 0)) return reportInvalidAmount(form, renegRemaining);
    if (!(monthly >= 0)) return reportInvalidAmount(form, renegMonthly);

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
      const saved = await onRenegotiate({
        id: renegTarget.id,
        remaining_balance: rem,
        review_date: renegReviewDate || null,
        notes: renegNotes.trim(),
        phases,
      });
      if (saved) setRenegTarget(null);
    } finally {
      setSavingReneg(false);
    }
  };

  const handleCreateCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseAmount(cTotal);
    const monthly = parseAmount(cMonthly);
    const months = Math.max(1, Number(cMonths) || 1);
    if (!cTitle.trim()) return;
    if (!(total > 0)) return reportInvalidAmount(e.currentTarget as HTMLFormElement, cTotal);
    if (!(monthly >= 0)) return reportInvalidAmount(e.currentTarget as HTMLFormElement, cMonthly);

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
      const saved = await onCreateCommitment({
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
      if (!saved) return;
      setCTitle("");
      setCTotal("");
      setCNotes("");
      setCreateOpen(false);
    } finally {
      setSavingNew(false);
    }
  };

  // Années fiscales dynamiques : glissantes (N+1, N, N-1) + toutes les archives contenant des pièces
  const availableTaxYears = useMemo(() => {
    const nowYear = new Date().getFullYear();
    const years = new Set<number>([nowYear + 1, nowYear, nowYear - 1]);
    for (const t of data.transactions) {
      if (t.tax_category && Number.isFinite(t.tax_year) && t.tax_year >= 2020) {
        years.add(t.tax_year);
      }
    }
    for (const r of data.recurringItems) {
      if (!r.active || !r.tax_category) continue;
      for (const ym of r.paid_months) {
        const y = Number(ym.slice(0, 4));
        if (Number.isFinite(y) && y >= 2020) years.add(y);
      }
    }
    for (const c of data.commitments) {
      if (c.tax_category !== "impots_versements" && c.commitment_type !== "tax_plan") continue;
      for (const ym of c.paid_months ?? []) {
        const y = Number(ym.slice(0, 4));
        if (Number.isFinite(y) && y >= 2020) years.add(y);
      }
      const sched = buildCommitmentSchedule(c);
      for (const slot of sched.slots) {
        if (slot.isPaid) {
          const y = Number(slot.yearMonth.slice(0, 4));
          if (Number.isFinite(y) && y >= 2020) years.add(y);
        }
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [data.transactions, data.recurringItems, data.commitments]);

  // Données fiscales Belgique (Tax-on-web) :
  // Agrège AUTOMATIQUEMENT les opérations étiquetées, les factures récurrentes déductibles pointées
  // ET les mensualités payées des plans d'apurement SPF Finances.
  const taxData = useMemo(() => {
    interface TaxEntry {
      id: string;
      title: string;
      amount: number;
      tax_category: string;
      occurred_on: string;
      receipt_label: string | null;
      notes: string;
      source: "transaction" | "recurring" | "commitment";
    }

    const entries: TaxEntry[] = [];

    for (const t of data.transactions) {
      if (t.tax_category && t.tax_year === taxYear) {
        entries.push({
          id: t.id,
          title: t.title,
          amount: t.amount,
          tax_category: t.tax_category,
          occurred_on: t.occurred_on,
          receipt_label: t.receipt_label,
          notes: t.notes,
          source: "transaction",
        });
      }
    }

    for (const r of data.recurringItems) {
      if (!r.active || !r.tax_category) continue;
      for (const ym of r.paid_months) {
        if (!ym.startsWith(`${taxYear}-`)) continue;
        const alreadyLogged = entries.some(
          (e) =>
            e.tax_category === r.tax_category &&
            e.occurred_on.startsWith(ym) &&
            Math.abs(e.amount - r.amount) < 0.01 &&
            e.title.toLowerCase().includes(r.title.toLowerCase())
        );
        if (alreadyLogged) continue;
        const dayStr = String(Math.min(28, Math.max(1, r.due_day))).padStart(2, "0");
        entries.push({
          id: `rec-${r.id}-${ym}`,
          title: `${r.title} — ${formatYearMonthFr(ym)}`,
          amount: r.amount,
          tax_category: r.tax_category,
          occurred_on: `${ym}-${dayStr}`,
          receipt_label: "Facture pointée",
          notes: r.notes,
          source: "recurring",
        });
      }
    }

    // 3. Collecte automatique des mensualités payées des engagements SPF Finances
    for (const com of data.commitments) {
      const catCode =
        com.tax_category || (com.commitment_type === "tax_plan" ? "impots_versements" : null);
      if (!catCode) continue;

      const schedule = buildCommitmentSchedule(com);
      const paidSlots = schedule.slots.filter(
        (s) => s.isPaid && !s.isBalloon && s.yearMonth.startsWith(`${taxYear}-`)
      );

      for (const slot of paidSlots) {
        const alreadyLogged = entries.some(
          (e) =>
            e.tax_category === catCode &&
            e.occurred_on.startsWith(slot.yearMonth) &&
            Math.abs(e.amount - slot.amount) < 0.01
        );
        if (alreadyLogged) continue;

        entries.push({
          id: `com-${com.id}-${slot.yearMonth}`,
          title: `${com.title} — ${formatYearMonthFr(slot.yearMonth)}`,
          amount: slot.amount,
          tax_category: catCode,
          occurred_on: `${slot.yearMonth}-01`,
          receipt_label: "Mensualité SPF payée",
          notes: com.creditor,
          source: "commitment",
        });
      }
    }

    entries.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));

    const byCat = TAX_CATEGORIES.map((meta) => {
      const items = entries.filter((e) => e.tax_category === meta.code);
      const total = round2(items.reduce((s, e) => s + e.amount, 0));
      const benefit = estimateTaxCategoryBenefit(meta.code, total, taxYear);
      return { meta, items, total, benefit };
    });
    const grandTotal = round2(byCat.reduce((s, c) => s + c.total, 0));
    const totalEstimatedSaving = round2(
      byCat.reduce((s, c) => s + c.benefit.estimatedSaving, 0)
    );
    const totalsMap: Record<string, number> = {};
    for (const c of byCat) {
      totalsMap[c.meta.code] = c.total;
    }
    return { byCat, yearTxs: entries, grandTotal, totalEstimatedSaving, totalsMap };
  }, [data.transactions, data.recurringItems, data.commitments, taxYear]);

  const copyTaxCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 1800);
    } catch {
      // Fallback silencieux si clipboard non disponible
    }
  };

  const exportTaxCsv = () => {
    const sanitizeCsvCell = (val: string) => {
      const cleaned = val.replace(/[\r\n;]+/g, " ").trim();
      return /^[=+\-@\t]/.test(cleaned) ? `'${cleaned}` : cleaned;
    };
    const header = "Date;Catégorie Tax-on-web;Code;Libellé;Montant (EUR);Justificatif;Note";
    const rows = taxData.yearTxs.map((tx) => {
      const meta = TAX_CATEGORIES.find((c) => c.code === tx.tax_category);
      return [
        sanitizeCsvCell(tx.occurred_on),
        sanitizeCsvCell(meta?.label ?? tx.tax_category ?? ""),
        sanitizeCsvCell(meta?.taxOnWebCode ?? ""),
        sanitizeCsvCell(tx.title),
        tx.amount.toFixed(2).replace(".", ","),
        sanitizeCsvCell(tx.receipt_label ?? ""),
        sanitizeCsvCell(tx.notes),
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

  const exportTaxPdf = () => {
    const pdfBytes = buildTaxSummaryPdf({
      year: taxYear,
      grandTotal: taxData.grandTotal,
      estimatedSaving: taxData.totalEstimatedSaving,
      userName: data.user?.display_name,
      categories: taxData.byCat.map(({ meta, items, total, benefit }) => ({
        code: meta.code,
        label: meta.label,
        taxOnWebCode: meta.taxOnWebCode,
        ficheRef: meta.ficheRef,
        total,
        count: items.length,
        deductibleNote:
          benefit.note ??
          (meta.code === "pension_alimentaire" && total > 0
            ? `Déductible ${taxYear} (${Math.round(getAlimonyDeductibleRate(taxYear) * 100)} % SPF) : ${formatEur(round2(total * getAlimonyDeductibleRate(taxYear)))}`
            : null),
      })),
      entries: taxData.yearTxs.map((tx) => {
        const meta = TAX_CATEGORIES.find((c) => c.code === tx.tax_category);
        return {
          occurred_on: tx.occurred_on,
          title: tx.title,
          taxOnWebCode: meta?.taxOnWebCode ?? "",
          categoryLabel: meta?.label ?? tx.tax_category,
          receiptLabel: tx.receipt_label,
          amount: tx.amount,
        };
      }),
    });

    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ankora_Impots_Belgique_${taxYear}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setPdfFeedback(true);
    setTimeout(() => setPdfFeedback(false), 2600);
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Segmented Control haute lisibilité */}
      <div className="apple-segmented grid grid-cols-2 text-[13px] font-semibold">
        <button
          type="button"
          onClick={() => handleSectionChange("commitments")}
          className={`rounded-[13px] py-2.5 transition ${
            section === "commitments"
              ? "apple-segmented-active"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Engagements & SPF
        </button>
        <button
          type="button"
          onClick={() => handleSectionChange("taxes")}
          className={`rounded-[13px] py-2.5 transition ${
            section === "taxes"
              ? "apple-segmented-active"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Impôts (Tax-on-web)
        </button>
      </div>

      {/* Bandeau Toast d'annulation après paiement d'une mensualité */}
      {undoBanner && (
        <div className="animate-sheet flex items-center justify-between gap-3 rounded-[18px] border border-[var(--gold)]/40 bg-[var(--gold-soft)] px-4 py-3 text-[13px]">
          <div className="min-w-0">
            <p className="truncate font-semibold text-[var(--gold)]">
              Mensualité enregistrée ({formatEur(undoBanner.paidAmount)})
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {undoBanner.title} — clique sur Annuler en cas d&apos;erreur.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleUndoNow}
              className="flex items-center gap-1 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[12px] font-bold text-black transition active:scale-95"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Annuler
            </button>
            <button
              type="button"
              onClick={() => setUndoBanner(null)}
              className="rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {section === "commitments" ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--gold)]">
                Total restant dû
              </p>
              <p className="display-figure text-[30px] font-bold">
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
              className="apple-btn-primary flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-semibold"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" /> Engagement
            </button>
          </div>

          <div className="space-y-4">
            {data.commitments.map((com) => {
              const paidSoFar = round2(Math.max(0, com.total_initial - com.remaining_balance));
              const progressPct = Math.min(
                100,
                Math.round((paidSoFar / Math.max(1, com.total_initial)) * 100)
              );
              const schedule = buildCommitmentSchedule(com);
              const totalMonthsPaid = schedule.totalPaid;
              const totalInstallments = schedule.totalInstallments;
              const firstPhase = com.phases[0];
              const lastPhase = com.phases[com.phases.length - 1];
              const scheduleSummary =
                firstPhase?.start_date && lastPhase?.start_date
                  ? `${formatLongDateFr(firstPhase.start_date)} → ${formatLongDateFr(lastPhase.start_date)}`
                  : null;
              const breakdownSummary = com.phases
                .map((p) =>
                  p.is_balloon_balance
                    ? `solde final ${formatEur(p.monthly_amount)}`
                    : `${p.months_count} × ${formatEur(p.monthly_amount)}`
                )
                .join(" + ");

              return (
                <section key={com.id} className="apple-card p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] text-[var(--gold)]">
                        <Landmark className="h-5 w-5" />
                      </span>
                      <div>
                        <h3 className="text-[16px] font-semibold tracking-tight">{com.title}</h3>
                        <p className="text-[12px] text-[var(--text-secondary)]">
                          {com.creditor} · {schedule.regularPaid}/{schedule.regularCount} mensualités
                          {schedule.hasBalloon
                            ? ` (${totalMonthsPaid}/${totalInstallments} échéances)`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(com)}
                        aria-label="Modifier l'engagement"
                        className="rounded-full bg-[var(--bg-control)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <ConfirmDeleteButton
                        label="Supprimer l'engagement"
                        onConfirm={() => {
                          setUndoBanner(null);
                          onDeleteCommitment(com.id);
                        }}
                        className="rounded-full bg-[var(--bg-control)] p-2 text-[var(--text-muted)] hover:text-[var(--red)]"
                      />
                    </div>
                  </div>

                  {/* Bandeau Échéancier clair + marqueur renégociation prévue */}
                  {(scheduleSummary || breakdownSummary || schedule.renegotiationLabel) && (
                    <div className="mt-3 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2 text-[11.5px] text-[var(--text-secondary)]">
                      {scheduleSummary && (
                        <p className="font-semibold text-[var(--text-primary)]">
                          Échéancier : {scheduleSummary}
                          {schedule.lastRegularMonthLabel
                            ? ` (mensualités jusqu'en ${schedule.lastRegularMonthLabel})`
                            : ""}
                        </p>
                      )}
                      {breakdownSummary && (
                        <p className="mt-0.5 tabular-nums">
                          {schedule.regularPaid}/{schedule.regularCount} mensualités payées
                          {schedule.hasBalloon ? ` · ${totalMonthsPaid}/${totalInstallments} échéances` : ""} · {breakdownSummary}
                        </p>
                      )}
                      {schedule.renegotiationLabel && (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-full border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--gold)]">
                          {schedule.renegotiationLabel}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Solde & barre de progression */}
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between tabular-nums">
                      <span className="display-figure text-[28px] font-bold text-[var(--gold)]">
                        {formatEur(com.remaining_balance)}
                      </span>
                      <span className="text-[12px] text-[var(--text-secondary)]">
                        Payé : {formatEur(paidSoFar)} / {formatEur(com.total_initial)} ({progressPct} %)
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-control)]">
                      <div
                        style={{ width: `${progressPct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-300"
                      />
                    </div>
                  </div>

                  {/* Timeline des paliers */}
                  <div className="mt-4 space-y-2">
                    {com.phases.map((p) => (
                      <div
                        key={p.id}
                        className={`rounded-[16px] border px-3.5 py-3 ${
                          p.is_balloon_balance
                            ? "border-[var(--gold)]/35 bg-[var(--gold-soft)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-control)]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                          <span className="flex flex-wrap items-center gap-1.5 font-semibold">
                            <span>{p.label}</span>
                            {p.is_balloon_balance && com.renegotiable && (
                              <span className="rounded-full border border-[var(--gold)]/45 bg-[var(--gold)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--gold)]">
                                Renégociation prévue
                              </span>
                            )}
                          </span>
                          <span className="font-bold tabular-nums">
                            {p.is_balloon_balance
                              ? formatEur(p.monthly_amount)
                              : `${formatEur(p.monthly_amount)} / mois`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                          {p.is_balloon_balance
                            ? `Échéance prévue : ${formatShortDate(p.start_date || com.review_date)} — plan à renégocier avant cette date`
                            : `${p.months_paid} / ${p.months_count} mensualités payées${
                                schedule.lastRegularMonthLabel
                                  ? ` · jusqu'en ${schedule.lastRegularMonthLabel}`
                                  : ""
                              }`}
                        </p>
                      </div>
                    ))}
                  </div>

                  {com.notes && (
                    <p className="mt-3 text-[12px] text-[var(--text-secondary)]">{com.notes}</p>
                  )}

                  {/* Actions complètes avec droit à l'erreur (-1, +Payer, Renégocier) */}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={totalMonthsPaid <= 0}
                      onClick={async () => {
                        const matchingUndoId =
                          undoBanner && undoBanner.commitmentId === com.id
                            ? undoBanner.createdTransactionId
                            : undefined;
                        setUndoBanner(null);
                        await onUnpayInstallment({
                          id: com.id,
                          undo_transaction_id: matchingUndoId,
                        });
                      }}
                      aria-label="Annuler 1 mensualité"
                      className="flex items-center gap-1 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-2.5 text-[12px] font-semibold text-[var(--text-secondary)] transition active:scale-95 disabled:opacity-35"
                    >
                      <Minus className="h-3.5 w-3.5" /> 1
                    </button>

                    <button
                      type="button"
                      disabled={com.remaining_balance <= 0}
                      onClick={() => handlePayWithUndo(com.id)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-3 py-2.5 text-[13px] font-semibold text-[var(--brand-strong)] transition active:scale-[0.98] disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Payer 1 mensualité
                    </button>

                    <button
                      type="button"
                      onClick={() => openRenegotiate(com)}
                      className="flex items-center justify-center gap-1.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
                    >
                      <SlidersHorizontal className="h-4 w-4" /> Renégocier
                    </button>
                  </div>
                </section>
              );
            })}
          </div>

          <LoansCard data={data} onOpenBills={onOpenBills} />
        </>
      ) : (
        /* ESPACE IMPÔTS BELGIQUE / TAX-ON-WEB */
        <div className="space-y-4">
          <section className="apple-hero p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                  Préparation Tax-on-web · Belgique
                </p>
                <p className="display-figure display-figure-gradient mt-1 text-[34px] font-bold">
                  {formatEur(taxData.grandTotal)}
                </p>
                <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                  Total des éléments fiscaux suivis sur {taxYear} ({taxData.yearTxs.length}{" "}
                  {taxData.yearTxs.length > 1 ? "pièces" : "pièce"})
                </p>
                {taxData.totalEstimatedSaving > 0 && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--green)]/30 bg-[var(--green-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--green)] tabular-nums">
                    <Sparkles className="h-3.5 w-3.5" />
                    Réduction directe estimée : ~{formatEur(taxData.totalEstimatedSaving)}
                  </p>
                )}
              </div>
              <div className="w-36 shrink-0">
                <AppleSelect
                  value={String(taxYear)}
                  onChange={(v) => setTaxYear(Number(v))}
                  compact
                  floating
                  options={availableTaxYears.map((y) => ({
                    value: String(y),
                    label: `Revenus ${y}`,
                  }))}
                />
              </div>
            </div>

            <div className="mt-3 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Collecte automatique :</strong> chaque
              facture déductible pointée (ex. <em>Pension alimentaire</em>), chaque mensualité SPF
              enregistrée et chaque dépense marquée « Impôts » apparaît ici automatiquement pour{" "}
              {taxYear}.
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenQuickExpense}
                className="apple-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[13px] px-3 py-2.5 text-[13px] font-semibold"
              >
                <Plus className="h-4 w-4 stroke-[2.5]" /> Ajouter une pièce
              </button>
              <button
                type="button"
                onClick={exportTaxCsv}
                className="flex items-center justify-center gap-1.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition active:scale-[0.98]"
              >
                <Download className="h-4 w-4 text-[var(--brand-strong)]" /> CSV
              </button>
              <button
                type="button"
                onClick={exportTaxPdf}
                className="flex items-center justify-center gap-1.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.98]"
              >
                {pdfFeedback ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-[var(--green)]" /> PDF prêt ✓
                  </>
                ) : (
                  <>
                    <Printer className="h-4 w-4 text-[var(--brand-strong)]" /> PDF
                  </>
                )}
              </button>
              <a
                href="https://eservices.minfin.fgov.be/myminfin-web/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)] active:scale-[0.98]"
              >
                MyMinfin <ExternalLink className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
              </a>
            </div>

            {/* Carte d'accès direct à l'Auditeur de déclaration / PDS MyMinfin */}
            <button
              type="button"
              onClick={() => setAuditorOpen(true)}
              className="mt-3 flex w-full items-center justify-between gap-3 rounded-[16px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] px-4 py-3 text-left transition hover:brightness-110 active:scale-[0.99]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--brand)] text-white shadow">
                  <FileSearch className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-bold text-[var(--text-primary)]">
                    Auditer ma déclaration ou PDS MyMinfin (PDF)
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-secondary)]">
                    Proposition de déclaration simplifiée (PDS) ou complète · Comparaison multi-années &amp; régularisation
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand-strong)]">
                Ouvrir
              </span>
            </button>
          </section>

          {/* Avertissement légal fiscal Belgique */}
          <div className="flex items-start gap-2.5 rounded-[14px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--gold)]" />
            <p>
              <strong className="text-[var(--text-primary)]">Avertissement indicatif :</strong>{" "}
              Outil d&apos;aide à la préparation fiscale belge (revenus {taxYear}) — ne remplace pas
              un comptable. Vérifie toujours tes plafonds officiels sur MyMinfin avant de valider
              ta déclaration.
            </p>
          </div>

          <div className="space-y-3">
            {taxData.byCat.map(({ meta, items, total, benefit }) => {
              const pctCeiling = meta.ceiling
                ? Math.min(100, Math.round((total / meta.ceiling) * 100))
                : null;
              return (
                <div key={meta.code} className="apple-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold">{meta.label}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2">
                        <p className="text-[11px] font-medium text-[var(--brand-strong)]">
                          {meta.taxOnWebCode}
                        </p>
                        {meta.copyCode !== "SPF" && (
                          <button
                            type="button"
                            onClick={() => copyTaxCode(meta.copyCode)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] transition hover:border-[var(--brand)] hover:text-[var(--text-primary)]"
                          >
                            {copiedCode === meta.copyCode ? (
                              <>
                                <Check className="h-2.5 w-2.5 text-[var(--green)]" /> Copié
                              </>
                            ) : (
                              <>
                                <Copy className="h-2.5 w-2.5" /> Code {meta.copyCode}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                    <span className="display-figure shrink-0 text-[17px] font-bold">
                      {formatEur(total)}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--text-secondary)]">{meta.hint}</p>
                  <p className="mt-1 text-[10.5px] font-medium text-[var(--text-muted)]">
                    Justificatif attendu : {meta.ficheRef}
                  </p>

                  {benefit.note && (
                    <div className="mt-2.5 rounded-[12px] border border-[var(--brand)]/25 bg-[var(--brand-soft)] px-3 py-2 text-[11.5px] font-medium text-[var(--brand-strong)] tabular-nums">
                      {benefit.note}
                    </div>
                  )}

                  {benefit.warning && (
                    <div className="mt-2 flex items-start gap-2 rounded-[12px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-3 py-2 text-[11.5px] leading-snug text-[var(--gold)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{benefit.warning}</span>
                    </div>
                  )}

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

          {/* Guide Comptable Belgique & Check-list MyMinfin */}
          <section className="apple-card overflow-hidden">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <BookOpen className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold">
                    Mémo Comptable Belgique &amp; Check-list MyMinfin
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Calendrier SPF, fiches 281, avantages supprimés &amp; passerelle Tax-on-web
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                  guideOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {guideOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] px-4 py-3.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[var(--text-primary)]">
                      1. Calendrier officiel SPF Finances (repères légaux)
                    </p>
                    <a
                      href="https://finances.belgium.be/fr/particuliers/declaration_impot/delai-rentree"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-strong)] hover:underline"
                    >
                      Source SPF <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    <li>• <strong>Fin avril / début mai :</strong> Mise en ligne de la déclaration &amp; de la PDS sur MyMinfin.</li>
                    <li>• <strong>30 juin :</strong> Date limite déclaration papier (ou modification papier de la PDS).</li>
                    <li>• <strong>15 juillet (règle générale · 19 juil. en 2026) :</strong> Date limite Tax-on-web / MyMinfin (y compris via comptable pour les déclarations simples).</li>
                    <li>• <strong>16 octobre (revenus spécifiques · reporté au 16 nov. en 2026) :</strong> Indépendants, dirigeants et revenus étrangers.</li>
                  </ul>
                  <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    Les dates définitives de l&apos;exercice 2027 (revenus 2026) sont confirmées par le SPF Finances au printemps 2027.
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3">
                  <p className="font-semibold text-[var(--text-primary)]">
                    2. Fiches 281 à croiser avant de signer
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    <li>• <strong>281.10 :</strong> Rémunérations &amp; précompte professionnel (employeur).</li>
                    <li>• <strong>281.60 :</strong> Épargne-pension &amp; emprunts hypothécaires.</li>
                    <li>• <strong>281.61 :</strong> Assurances-vie individuelles (épargne à long terme).</li>
                    <li>• <strong>281.86 :</strong> Frais de garde d&apos;enfants (&lt; 14 ans).</li>
                  </ul>
                </div>

                <div className="rounded-[14px] border border-[var(--gold)]/25 bg-[var(--gold-soft)] p-3">
                  <p className="font-semibold text-[var(--gold)]">
                    3. Rappel réformes : avantages fédéraux supprimés
                  </p>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    L&apos;<strong>assurance protection juridique</strong>, l&apos;installation d&apos;une{" "}
                    <strong>borne de recharge à domicile</strong> et les{" "}
                    <strong>titres-services en Flandre</strong> (depuis 2025) ne donnent plus droit
                    à une réduction d&apos;impôt.
                  </p>
                </div>

                <div className="rounded-[14px] border border-[var(--brand)]/25 bg-[var(--brand-soft)] p-3">
                  <p className="font-semibold text-[var(--brand-strong)]">
                    4. Pourquoi pas d&apos;envoi direct vers Tax-on-web ?
                  </p>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Pour ta sécurité, le SPF Finances réserve la soumission directe au portail
                    officiel <strong>MyMinfin</strong> (Itsme / eID) ou au portail comptable agréé
                    (TaxWorkBox). Ankora prépare ton dossier légal complet : copie chaque code en
                    1 clic, exporte ton PDF/CSV et vérifie le calcul final dans{" "}
                    <strong>Tax-Calc</strong> sur MyMinfin.
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Auditeur de déclaration / Proposition de déclaration simplifiée MyMinfin */}
      <TaxDeclarationAuditorModal
        open={auditorOpen}
        onClose={() => setAuditorOpen(false)}
        taxYear={taxYear}
        userName={data.user?.display_name}
        ankoraTotalsByCategory={taxData.totalsMap}
      />

      {/* BottomSheet Édition directe d'un engagement (correction d'erreur ou mise à jour manuelle) */}
      <BottomSheet
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Modifier l'engagement"
        subtitle="Corrige librement le solde, les montants, la date ou tes notes"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Intitulé</label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Organisme / Créancier
              </label>
              <input
                type="text"
                value={editCreditor}
                onChange={(e) => setEditCreditor(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Montant initial (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={editInitial}
                  onChange={(e) => setEditInitial(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Solde restant (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={editRemaining}
                  onChange={(e) => setEditRemaining(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] font-semibold tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Date de révision
              </label>
              <AppleDatePicker
                value={editReviewDate}
                onChange={setEditReviewDate}
                placeholder="Aucune date définie"
                allowClear
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Notes / Référence
              </label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
              />
            </div>
            {/* Aperçu dynamique "Ce que ça change" */}
            {editTarget && (
              <div className="rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[12px]">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Ce que ça change
                </p>
                {(() => {
                  const nextRem = parseAmount(editRemaining);
                  const nextInit = parseAmount(editInitial);
                  const deltaRem = Number.isFinite(nextRem)
                    ? round2(nextRem - editTarget.remaining_balance)
                    : 0;
                  const deltaInit = Number.isFinite(nextInit)
                    ? round2(nextInit - editTarget.total_initial)
                    : 0;
                  if (Math.abs(deltaRem) < 0.01 && Math.abs(deltaInit) < 0.01) {
                    return (
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        Aucun changement sur la fin ni sur le reste dû.
                      </p>
                    );
                  }
                  return (
                    <p className="mt-0.5 font-medium text-[var(--text-primary)] tabular-nums">
                      Reste dû : {formatEur(editTarget.remaining_balance)} →{" "}
                      <span className="text-[var(--brand-strong)]">
                        {formatEur(Number.isFinite(nextRem) ? nextRem : editTarget.remaining_balance)}
                      </span>{" "}
                      ({deltaRem >= 0 ? "+" : ""}
                      {formatEur(deltaRem)})
                    </p>
                  );
                })()}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={savingEdit}
            className="apple-btn-primary w-full rounded-[15px] py-3.5 text-[15px] font-semibold"
          >
            {savingEdit ? "Enregistrement..." : "Enregistrer les corrections"}
          </button>
        </form>
      </BottomSheet>

      {/* BottomSheet Renégociation d'un engagement */}
      <BottomSheet
        open={Boolean(renegTarget)}
        onClose={() => setRenegTarget(null)}
        title="Renégocier / Ajuster le plan"
        subtitle={renegTarget ? `${renegTarget.title} — ${renegTarget.creditor}` : ""}
      >
        <form onSubmit={handleSaveRenegotiate} className="space-y-4">
          <div className="apple-hero p-4 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Solde total restant à répartir
            </p>
            <div className="mt-1 flex items-center justify-center gap-1">
              <input
                type="text"
                inputMode="decimal"
                required
                value={renegRemaining}
                onChange={(e) => setRenegRemaining(e.target.value)}
                className="display-figure w-44 bg-transparent text-center text-[34px] font-bold text-[var(--text-primary)] focus:outline-none"
              />
              <span className="text-[20px] font-semibold text-[var(--text-muted)]">€</span>
            </div>
          </div>

          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Nouvelle mensualité (€)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={renegMonthly}
                onChange={(e) => setRenegMonthly(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[15px] font-semibold tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Nombre de mois
              </label>
              <AppleNumberStepper
                value={Number(renegMonths) || 6}
                onChange={(v) => setRenegMonths(String(v))}
                min={1}
                max={120}
                unit="mois"
                presets={[3, 6, 12, 18, 24]}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-[16px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-3.5 py-3 text-[13px] text-[var(--gold)]">
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {renegBalloonPreview > 0
                ? `Après ${renegMonths} mois, il restera un solde renégociable de ${formatEur(renegBalloonPreview)}.`
                : "Ce nouveau plan solde l'intégralité de ton engagement !"}
            </span>
          </div>

          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Date de prochaine révision (rappel)
              </label>
              <AppleDatePicker
                value={renegReviewDate}
                onChange={setRenegReviewDate}
                placeholder="Choisir une date de révision"
                allowClear
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Note / référence dossier
              </label>
              <textarea
                rows={2}
                value={renegNotes}
                onChange={(e) => setRenegNotes(e.target.value)}
                className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingReneg}
            className="apple-btn-primary w-full rounded-[15px] py-3.5 text-[15px] font-semibold"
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
          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Intitulé</label>
              <input
                type="text"
                required
                placeholder="Ex. Plan apurement SPF, Crédit travaux..."
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Organisme</label>
              <input
                type="text"
                value={cCreditor}
                onChange={(e) => setCCreditor(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Type</label>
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

          <div className="apple-card space-y-3.5 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Total dû (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="1500"
                  value={cTotal}
                  onChange={(e) => setCTotal(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  Mensualité (€)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={cMonthly}
                  onChange={(e) => setCMonthly(e.target.value)}
                  className="apple-input w-full px-3.5 py-2.5 text-[14px] tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Durée de l&apos;accord
              </label>
              <AppleNumberStepper
                value={Number(cMonths) || 6}
                onChange={(v) => setCMonths(String(v))}
                min={1}
                max={120}
                unit="mois"
                presets={[3, 6, 12, 24]}
              />
            </div>
          </div>

          <div className="apple-card space-y-3.5 p-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                Date de révision (si solde restant)
              </label>
              <AppleDatePicker
                value={cReviewDate}
                onChange={setCReviewDate}
                placeholder="Choisir une date de révision"
                allowClear
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[var(--text-secondary)]">Notes</label>
              <input
                type="text"
                placeholder="Communication structurée, accord..."
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingNew}
            className="apple-btn-primary w-full rounded-[15px] py-3.5 text-[15px] font-semibold"
          >
            {savingNew ? "Création..." : "Créer cet engagement"}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
