"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Zap,
} from "lucide-react";
import { AnkoraLogoMark } from "./AnkoraLogo";
import { CategoryIcon } from "./CategoryIcon";
import { formatEur, getLocalIsoDate } from "@/lib/budget";
import { SMART_CATEGORIES } from "@/lib/smart-categories";
import type { BootstrapPayload, TransactionKind } from "@/lib/types";

interface ExpressExpenseViewProps {
  initialData: BootstrapPayload;
}

const QUICK_CHIPS = [5, 10, 20, 50];

export function ExpressExpenseView({ initialData }: ExpressExpenseViewProps) {
  const [data, setData] = useState<BootstrapPayload>(initialData);
  const [kind, setKind] = useState<Exclude<TransactionKind, "transfer">>("expense");
  const [amountStr, setAmountStr] = useState("");
  const [note, setNote] = useState("");
  const [busyCat, setBusyCat] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<{
    id?: string;
    label: string;
    amount: number;
  } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", data.settings.theme);
  }, [data.settings.theme]);

  const defaultExpenseAccount =
    data.accounts.find((a) => a.role === "daily") ??
    data.accounts.find((a) => a.role === "main") ??
    data.accounts[0] ??
    null;
  const defaultMainAccount =
    data.accounts.find((a) => a.role === "main") ?? data.accounts[0] ?? null;

  const targetAccount = kind === "expense" ? defaultExpenseAccount : defaultMainAccount;

  const parseAmount = (raw: string) => {
    const cleaned = raw.replace(/\s+/g, "").replace(/€/g, "").replace(",", ".");
    return Number(cleaned);
  };

  const addChip = (delta: number) => {
    const cur = parseAmount(amountStr) || 0;
    const next = Math.round((cur + delta) * 100) / 100;
    setAmountStr(String(next).replace(".", ","));
    setErrorMsg(null);
  };

  const handleSave = async (categoryId: string) => {
    setErrorMsg(null);
    const numeric = parseAmount(amountStr);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setErrorMsg("Saisis d'abord le montant en € puis touche une catégorie.");
      return;
    }

    setBusyCat(categoryId);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: note.trim() || (kind === "income" ? "Rentrée rapide" : categoryId),
          amount: numeric,
          kind,
          account_id: targetAccount?.id ?? null,
          to_account_id: null,
          category: kind === "income" ? "Revenus" : categoryId,
          tax_category: null,
          receipt_label: null,
          occurred_on: getLocalIsoDate(),
          notes: "Ajout express (widget)",
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg((json.error as string) || "Impossible d'enregistrer l'opération.");
        return;
      }
      if (json && json.settings) {
        setData(json as BootstrapPayload);
      }
      const createdId =
        typeof json?.lastActionMeta?.transactionId === "string"
          ? json.lastActionMeta.transactionId
          : undefined;

      setSavedBanner({
        id: createdId,
        label: note.trim() || (kind === "income" ? "Rentrée rapide" : categoryId),
        amount: numeric,
      });
      setAmountStr("");
      setNote("");
    } catch {
      setErrorMsg("Connexion impossible. Réessayez dans un instant.");
    } finally {
      setBusyCat(null);
    }
  };

  const handleUndo = async () => {
    if (!savedBanner?.id) {
      setSavedBanner(null);
      return;
    }
    try {
      const res = await fetch(`/api/transactions?id=${encodeURIComponent(savedBanner.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const next = (await res.json().catch(() => null)) as BootstrapPayload | null;
        if (next && next.settings) setData(next);
      }
    } finally {
      setSavedBanner(null);
    }
  };

  return (
    <div className="ankora-ambient min-h-dvh text-[var(--text-primary)]">
      <div className="safe-pt-page safe-pb mx-auto flex min-h-dvh max-w-md flex-col justify-between px-4 pb-8">
        <div className="space-y-4">
          {/* Top bar ultra-légère */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AnkoraLogoMark className="h-9 w-9 shrink-0" />
              <div>
                <p className="flex items-center gap-1 text-[15px] font-bold leading-none">
                  <Zap className="h-3.5 w-3.5 text-[var(--brand-strong)]" />
                  Saisie Express
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Compte : {targetAccount?.name ?? "Principal"} ({formatEur(targetAccount?.balance ?? 0)})
                </p>
              </div>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-control)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--brand)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Ankora
            </Link>
          </header>

          {/* Switch Dépense / Rentrée */}
          <div className="apple-segmented grid grid-cols-2 text-[12.5px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setKind("expense");
                setErrorMsg(null);
              }}
              className={`rounded-[12px] py-2 transition ${
                kind === "expense"
                  ? "apple-segmented-active"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Dépense
            </button>
            <button
              type="button"
              onClick={() => {
                setKind("income");
                setErrorMsg(null);
              }}
              className={`rounded-[12px] py-2 transition ${
                kind === "income"
                  ? "apple-segmented-active"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              Rentrée
            </button>
          </div>

          {/* Zone Montant tactile */}
          <section className="apple-hero p-5 text-center">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--brand-strong)]">
              {kind === "expense"
                ? "1. Tape le montant · 2. Touche la catégorie"
                : "1. Tape le montant · 2. Valide la rentrée"}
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
                className="display-figure w-48 bg-transparent text-center text-[46px] font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
              <span className="text-[26px] font-semibold text-[var(--text-muted)]">€</span>
            </div>

            <div className="mt-3 flex justify-center gap-1.5">
              {QUICK_CHIPS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addChip(val)}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3 py-1 text-[12px] font-semibold text-[var(--text-primary)] tabular-nums transition active:scale-95"
                >
                  +{val} €
                </button>
              ))}
            </div>

            <input
              type="text"
              placeholder="Magasin ou note rapide (optionnel)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="apple-input mt-3.5 w-full px-3.5 py-2 text-center text-[13.5px]"
            />
          </section>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[14px] border border-[var(--red)]/35 bg-[var(--red-soft)] px-3.5 py-2.5 text-[12.5px] font-semibold text-[var(--red)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedBanner && (
            <div
              role="status"
              className="animate-sheet flex items-center justify-between gap-2 rounded-[16px] border border-[var(--green)]/35 bg-[var(--green-soft)] px-3.5 py-3 text-[12.5px] font-semibold text-[var(--green)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  Enregistré : {savedBanner.label} ({formatEur(savedBanner.amount)})
                </span>
              </span>
              {savedBanner.id && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" /> Annuler
                </button>
              )}
            </div>
          )}

          {/* 1 tap catégorie = enregistré */}
          {kind === "expense" ? (
            <section className="apple-card p-4">
              <p className="mb-3 text-[12px] font-semibold text-[var(--text-secondary)]">
                Touche une catégorie pour valider instantanément :
              </p>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SMART_CATEGORIES.slice(0, 8).map((cat) => {
                  const shortLabel = cat.id.split(" & ")[0];
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      disabled={busyCat !== null}
                      onClick={() => handleSave(cat.id)}
                      className="flex flex-col items-center justify-center gap-1.5 rounded-[16px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-2 py-3.5 text-center transition hover:border-[var(--brand)] active:scale-95 disabled:opacity-50"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
                        <CategoryIcon category={cat.id} className="h-5 w-5" />
                      </span>
                      <span className="text-[12px] font-semibold leading-tight text-[var(--text-primary)]">
                        {busyCat === cat.id ? "Envoi…" : shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <button
              type="button"
              disabled={busyCat !== null}
              onClick={() => handleSave("Revenus")}
              className="apple-btn-primary flex w-full items-center justify-center gap-2 rounded-[16px] py-3.5 text-[15px] font-semibold disabled:opacity-50"
            >
              <Sparkles className="h-4.5 w-4.5" />
              {busyCat ? "Enregistrement…" : "Enregistrer cette rentrée"}
            </button>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-[var(--text-muted)]">
          Astuce iPhone : lie <strong className="text-[var(--text-secondary)]">ankora.be/express</strong> à
          un Raccourci Apple sur ton écran verrouillé ou ton écran d&apos;accueil.
        </p>
      </div>
    </div>
  );
}
