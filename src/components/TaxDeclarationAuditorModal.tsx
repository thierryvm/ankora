"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FileSearch,
  FileUp,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BottomSheet } from "./BottomSheet";
import { formatEur, round2 } from "@/lib/budget";
import {
  buildTaxAuditRows,
  SAMPLE_PDS_TEXT,
  type MyMinfinParseResult,
  type TaxAuditRow,
} from "@/lib/tax-audit";
import { buildTaxCorrectionPdf } from "@/lib/tax-pdf";

interface TaxDeclarationAuditorModalProps {
  open: boolean;
  onClose: () => void;
  taxYear: number;
  userName?: string;
  ankoraTotalsByCategory: Record<string, number>;
}

export function TaxDeclarationAuditorModal({
  open,
  onClose,
  taxYear,
  userName,
  ankoraTotalsByCategory,
}: TaxDeclarationAuditorModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [inputMode, setInputMode] = useState<"pdf" | "text">("pdf");
  const [rawText, setRawText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [parsed, setParsed] = useState<MyMinfinParseResult | null>(null);
  const [sourceFileName, setSourceFileName] = useState<string>("");
  const [overrides, setOverrides] = useState<Record<string, number>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [pdfExported, setPdfExported] = useState(false);

  const effectiveYear = parsed?.detectedIncomeYear ?? taxYear;

  const baseRows: TaxAuditRow[] = useMemo(() => {
    if (!parsed) return [];
    return buildTaxAuditRows(parsed, ankoraTotalsByCategory, effectiveYear);
  }, [parsed, ankoraTotalsByCategory, effectiveYear]);

  const rows = useMemo(() => {
    return baseRows.map((r) => {
      const hasOverride = Object.prototype.hasOwnProperty.call(overrides, r.meta.code);
      const corrected = hasOverride ? overrides[r.meta.code] : r.correctedAmount;
      let actionLabel = r.actionLabel;
      if (corrected === 0 && r.declaredAmount === 0) {
        actionLabel = "AUCUNE";
      } else if (r.declaredAmount === 0 && corrected > 0) {
        actionLabel = "AJOUTER";
      } else if (Math.abs(corrected - r.declaredAmount) > 0.01) {
        actionLabel = "MODIFIER";
      } else {
        actionLabel = "CONFORME";
      }
      return { ...r, correctedAmount: corrected, actionLabel };
    });
  }, [baseRows, overrides]);

  const activeRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.declaredAmount > 0 ||
          r.ankoraAmount > 0 ||
          r.correctedAmount > 0 ||
          r.actionLabel === "AJOUTER" ||
          r.actionLabel === "MODIFIER"
      ),
    [rows]
  );

  const summary = useMemo(() => {
    const missing = activeRows.filter((r) => r.actionLabel === "AJOUTER").length;
    const modified = activeRows.filter((r) => r.actionLabel === "MODIFIER").length;
    const ok = activeRows.filter((r) => r.actionLabel === "CONFORME").length;
    return { missing, modified, ok };
  }, [activeRows]);

  const handleUploadPdf = async (file: File) => {
    setError(null);
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/tax-audit", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Impossible d'analyser ce fichier PDF.");
        return;
      }
      setParsed(json.parsed as MyMinfinParseResult);
      setSourceFileName(json.fileName || file.name);
      setOverrides({});
    } catch {
      setError("Erreur réseau lors de l'analyse du PDF.");
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeText = async (textToSend: string, label = "Texte collé MyMinfin") => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/tax-audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: textToSend }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Impossible d'analyser ce texte.");
        return;
      }
      setParsed(json.parsed as MyMinfinParseResult);
      setSourceFileName(label);
      setOverrides({});
    } catch {
      setError("Erreur réseau lors de l'analyse.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((cur) => (cur === code ? null : cur)), 1800);
    } catch {
      // Silencieux si presse-papiers indisponible
    }
  };

  const handleExportCorrectedPdf = () => {
    const pdfBytes = buildTaxCorrectionPdf({
      year: effectiveYear,
      userName,
      sourceFileName,
      rows: activeRows.map((r) => ({
        code: r.meta.copyCode,
        taxOnWebCode: r.meta.taxOnWebCode,
        label: r.meta.label,
        beforeAmount: r.declaredAmount,
        afterAmount: r.correctedAmount,
        action: r.actionLabel,
        note: r.warning ?? r.diagnosis,
      })),
    });

    const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ankora_Correction_TaxOnWeb_${effectiveYear}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setPdfExported(true);
    setTimeout(() => setPdfExported(false), 2600);
  };

  const sanitizeCsvCell = (value: string) => {
    const cleaned = value.replace(/[\r\n;]+/g, " ").trim();
    const safe = /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
    return `"${safe.replace(/"/g, '""')}"`;
  };

  const handleExportCorrectedCsv = () => {
    const header = "Code Tax-on-web;Rubrique;Avant MyMinfin (EUR);Corrigé (EUR);Action;Diagnostic";
    const lines = activeRows.map((r) =>
      [
        sanitizeCsvCell(r.meta.copyCode),
        sanitizeCsvCell(r.meta.label),
        r.declaredAmount.toFixed(2).replace(".", ","),
        r.correctedAmount.toFixed(2).replace(".", ","),
        sanitizeCsvCell(r.actionLabel),
        sanitizeCsvCell(r.warning ?? r.diagnosis),
      ].join(";")
    );
    const blob = new Blob(["\uFEFF" + [header, ...lines].join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Ankora_Correction_TaxOnWeb_${effectiveYear}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetAudit = () => {
    setParsed(null);
    setSourceFileName("");
    setOverrides({});
    setError(null);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Auditeur de déclaration MyMinfin"
      subtitle="Importe ta PDS ou déclaration PDF · Vérifie les oublis · Exporte la version corrigée"
    >
      <div className="space-y-4">
        {!parsed ? (
          <>
            {/* Choix PDF vs Texte collé */}
            <div className="apple-segmented grid grid-cols-2 text-[12.5px] font-semibold">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInputMode("pdf");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] py-2 transition ${
                  inputMode === "pdf" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                }`}
              >
                <FileUp className="h-3.5 w-3.5" /> Importer un PDF MyMinfin
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setInputMode("text");
                }}
                className={`flex items-center justify-center gap-1.5 rounded-[12px] py-2 transition ${
                  inputMode === "text" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
                }`}
              >
                <ClipboardPaste className="h-3.5 w-3.5" /> Coller le texte
              </button>
            </div>

            {inputMode === "pdf" ? (
              <div className="apple-card space-y-3 p-5 text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadPdf(f);
                    e.target.value = "";
                  }}
                />
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--brand)]/35 bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                  <FileSearch className="h-6 w-6" />
                </div>
                <div>
                  <p className="text-[14.5px] font-semibold">
                    Importe ta Proposition de déclaration simplifiée (PDS)
                  </p>
                  <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                    Télécharge le PDF depuis MyMinfin et dépose-le ici. Ankora compare chaque code
                    officiel (<code>1390</code>, <code>1361</code>, <code>1353</code>,{" "}
                    <code>1394</code>…) avec tes paiements réels.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => fileInputRef.current?.click()}
                    className="apple-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-semibold disabled:opacity-50"
                  >
                    <FileUp className="h-4 w-4" />
                    {loading ? "Analyse en cours..." : "Choisir mon PDF MyMinfin"}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                      handleAnalyzeText(SAMPLE_PDS_TEXT, "Exemple PDS MyMinfin (Démo)")
                    }
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-4 py-2.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
                    Tester avec un exemple PDS
                  </button>
                </div>
              </div>
            ) : (
              <div className="apple-card space-y-3 p-4">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  Colle les lignes de ta proposition de déclaration MyMinfin (codes + montants)
                </label>
                <textarea
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Ex.&#10;Revenus 2026&#10;1361-89   1.050,00&#10;1394-56   120,00"
                  className="apple-input w-full px-3.5 py-2.5 font-mono text-[12px]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_PDS_TEXT)}
                    className="text-[11.5px] font-semibold text-[var(--brand-strong)] underline"
                  >
                    Remplir avec un exemple PDS
                  </button>
                  <button
                    type="button"
                    disabled={loading || !rawText.trim()}
                    onClick={() => handleAnalyzeText(rawText)}
                    className="apple-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold disabled:opacity-50"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    {loading ? "Analyse..." : "Lancer l'audit"}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="flex items-start gap-2 rounded-[14px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3.5 py-2.5 text-[12px] text-[var(--red)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </p>
            )}

            <div className="flex items-center gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[11.5px] text-[var(--text-secondary)]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--green)]" />
              <span>
                <strong>100 % privé :</strong> ton PDF est lu en mémoire le temps de l&apos;audit,
                jamais enregistré sur un serveur externe ni transmis à un tiers.
              </span>
            </div>
          </>
        ) : (
          /* RÉSULTAT D'AUDIT + CORRECTION INTERACTIVE + EXPORT */
          <>
            <div className="apple-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
                    Audit terminé · Revenus {effectiveYear} (Exercice {effectiveYear + 1})
                  </p>
                  <p className="text-[13px] font-semibold">{sourceFileName}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {parsed.extractedCodes.length} code(s) Tax-on-web détecté(s) sur {parsed.pageCount}{" "}
                    page(s)
                    {parsed.salaryDetected
                      ? ` · Rémunérations détectées : ${formatEur(parsed.salaryDetected)}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={resetAudit}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" /> Changer de PDF
                </button>
              </div>

              {/* Compteurs d'audit */}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="rounded-[13px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-2 py-2">
                  <p className="text-[18px] font-bold text-[var(--red)]">{summary.missing}</p>
                  <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                    Oubli(s) à ajouter
                  </p>
                </div>
                <div className="rounded-[13px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-2 py-2">
                  <p className="text-[18px] font-bold text-[var(--gold)]">{summary.modified}</p>
                  <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                    Écart(s) à corriger
                  </p>
                </div>
                <div className="rounded-[13px] border border-[var(--green)]/30 bg-[var(--green-soft)] px-2 py-2">
                  <p className="text-[18px] font-bold text-[var(--green)]">{summary.ok}</p>
                  <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                    Conforme(s) ✓
                  </p>
                </div>
              </div>
            </div>

            {/* Lignes d'audit éditables */}
            {activeRows.length === 0 ? (
              <div className="apple-card p-4 text-center text-[12.5px] text-[var(--text-secondary)]">
                Aucun code fiscal connu n&apos;a été détecté dans ce document et aucune pièce n&apos;est
                encodée dans Ankora pour {effectiveYear}. Tu peux encoder tes pièces fiscales puis
                relancer l&apos;audit.
              </div>
            ) : (
              <div className="max-h-[42vh] space-y-2.5 overflow-y-auto pr-1">
                {activeRows.map((row) => {
                  const badgeStyle =
                    row.actionLabel === "AJOUTER"
                      ? "border-[var(--red)]/35 bg-[var(--red-soft)] text-[var(--red)]"
                      : row.actionLabel === "MODIFIER"
                        ? "border-[var(--gold)]/35 bg-[var(--gold-soft)] text-[var(--gold)]"
                        : "border-[var(--green)]/35 bg-[var(--green-soft)] text-[var(--green)]";

                  return (
                    <div key={row.meta.code} className="apple-card p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}
                          >
                            {row.actionLabel}
                          </span>
                          <p className="text-[13.5px] font-semibold">{row.meta.label}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(row.meta.copyCode)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--brand-strong)]"
                        >
                          {copiedCode === row.meta.copyCode ? (
                            <>
                              <Check className="h-3 w-3 text-[var(--green)]" /> Copié
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> Code {row.meta.copyCode}
                            </>
                          )}
                        </button>
                      </div>

                      <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                        {row.diagnosis}
                      </p>

                      {row.warning && (
                        <p className="mt-1.5 flex items-start gap-1.5 rounded-[10px] border border-[var(--gold)]/30 bg-[var(--gold-soft)] px-2.5 py-1.5 text-[11px] text-[var(--gold)]">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{row.warning}</span>
                        </p>
                      )}

                      <div className="mt-2.5 grid grid-cols-3 items-center gap-2 rounded-[13px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-2.5 text-[11.5px] tabular-nums">
                        <div>
                          <p className="text-[10px] text-[var(--text-muted)]">Lu MyMinfin</p>
                          <p className="font-semibold">{formatEur(row.declaredAmount)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[var(--text-muted)]">Prouvé Ankora</p>
                          <p className="font-semibold text-[var(--brand-strong)]">
                            {formatEur(row.ankoraAmount)}
                          </p>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-[var(--text-primary)]">
                            Corrigé (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={row.correctedAmount}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setOverrides((prev) => ({
                                ...prev,
                                [row.meta.code]: Number.isFinite(v) ? round2(Math.max(0, v)) : 0,
                              }));
                            }}
                            className="apple-input mt-0.5 w-full px-2 py-1 text-right text-[12.5px] font-bold"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Boutons d'export de la version corrigée */}
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportCorrectedPdf}
                  className="apple-btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-[14px] px-4 py-2.5 text-[13px] font-semibold"
                >
                  {pdfExported ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> PDF corrigé téléchargé ✓
                    </>
                  ) : (
                    <>
                      <Printer className="h-4 w-4" /> Exporter PDF corrigé (Tax-on-web)
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExportCorrectedCsv}
                  className="inline-flex items-center justify-center gap-1.5 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--text-primary)]"
                >
                  <Download className="h-4 w-4 text-[var(--brand-strong)]" /> CSV
                </button>
              </div>

              <a
                href="https://eservices.minfin.fgov.be/myminfin-web/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-1.5 rounded-[13px] border border-[var(--brand)]/35 bg-[var(--brand-soft)] py-2 text-[12px] font-semibold text-[var(--brand-strong)] transition hover:brightness-110"
              >
                Ouvrir MyMinfin pour reporter mes corrections <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
