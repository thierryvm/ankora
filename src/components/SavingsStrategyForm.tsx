"use client";

import { useMemo, type FormEvent, type ReactNode } from "react";
import { PiggyBank, Sparkles } from "lucide-react";
import { formatEur } from "@/lib/budget";
import { previewSavings } from "@/lib/savings-preview";
import type { BootstrapPayload } from "@/lib/types";
import type { SavingsDraft, SavingsPatch } from "@/lib/use-savings-draft";

interface SavingsStrategyFormProps {
  data: BootstrapPayload;
  draft: SavingsDraft;
  onSave: (patch: SavingsPatch) => Promise<void>;
  /** Shown between the settings and the save button. */
  children?: ReactNode;
}

/** The savings strategy, the same in the transfer plan and in the profile. */
export function SavingsStrategyForm({ data, draft, onSave, children }: SavingsStrategyFormProps) {
  const patch = useMemo<SavingsPatch>(
    () => ({
      savings_target_mode: draft.mode,
      savings_target_amount: draft.amount,
      savings_target_percent: draft.percent,
      living_floor_amount: draft.floor,
    }),
    [draft.mode, draft.amount, draft.percent, draft.floor]
  );
  const preview = useMemo(() => previewSavings(data, patch), [data, patch]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await onSave(patch);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Simulateur interactif d'objectif d'épargne libre */}
      <div className="apple-card space-y-3.5 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--green-soft)] text-[var(--green)]">
              <PiggyBank className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[14px] font-semibold">Stratégie d&apos;épargne libre</p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Hors provisions lissées (taxes & factures annuelles)
              </p>
            </div>
          </div>
        </div>

        <div className="apple-segmented grid grid-cols-3 text-[11px] font-semibold sm:text-[12px]">
          <button
            type="button"
            onClick={() => draft.setMode("smart")}
            className={`flex items-center justify-center gap-1 rounded-[11px] py-1.5 transition ${
              draft.mode === "smart" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
            }`}
          >
            <Sparkles className="h-3 w-3" /> Intelligent
          </button>
          <button
            type="button"
            onClick={() => draft.setMode("fixed")}
            className={`rounded-[11px] py-1.5 transition ${
              draft.mode === "fixed" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
            }`}
          >
            Fixe (€)
          </button>
          <button
            type="button"
            onClick={() => draft.setMode("percent")}
            className={`rounded-[11px] py-1.5 transition ${
              draft.mode === "percent" ? "apple-segmented-active" : "text-[var(--text-secondary)]"
            }`}
          >
            % rentrées
          </button>
        </div>

        {/* Raccourcis adaptés au mode choisi (zéro doublon € vs %) */}
        {draft.mode === "smart" ? (
          <div className="space-y-2.5">
            <div className="rounded-[14px] border border-[var(--brand)]/25 bg-[var(--brand-soft)]/50 p-3 text-[12px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--brand-strong)]">
                  Montant conseillé ce mois-ci
                </span>
                <strong className="text-[16px] tabular-nums text-[var(--green)]">
                  {formatEur(preview.effective)}
                </strong>
              </div>
              <p className="mt-1 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                Règle de base : 20 % du disponible après charges (
                {formatEur(preview.available)}, soit{" "}
                {formatEur(preview.rawSmart20)}), en protégeant toujours ton plancher
                de vie courante.
              </p>
              {preview.cappedByFloor && (
                <p className="mt-1.5 rounded-[10px] border border-[var(--gold)]/35 bg-[var(--gold-soft)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--gold)]">
                  Plafonné à {formatEur(preview.effective)} ce mois-ci pour préserver
                  ton plancher de {formatEur(draft.floor)} (au lieu de{" "}
                  {formatEur(preview.rawSmartUncapped)}).
                </p>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-[12px] tabular-nums">
                <span className="text-[var(--text-secondary)]">
                  Plancher reste à vivre protégé
                </span>
                <strong className="text-[14px] text-[var(--text-primary)]">
                  {formatEur(draft.floor)}
                </strong>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11.5px] font-semibold">
                {[450, 600, 750].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => draft.setFloor(val)}
                    className={`rounded-[11px] border py-1.5 tabular-nums transition active:scale-95 ${
                      draft.floor === val
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                    }`}
                  >
                    Min. {val} €
                  </button>
                ))}
              </div>
              <input
                type="range"
                min={250}
                max={1500}
                step={25}
                value={draft.floor}
                onChange={(e) => draft.setFloor(Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </div>
          </div>
        ) : draft.mode === "fixed" ? (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-[12px] font-semibold">
              {[150, 250, 400].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => draft.setAmount(val)}
                  className={`rounded-[11px] border py-2 tabular-nums transition active:scale-95 ${
                    draft.amount === val
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                  }`}
                >
                  {val} € / mois
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-[13px] tabular-nums">
              <span className="text-[var(--text-secondary)]">Montant libre par mois</span>
              <strong className="text-[16px] text-[var(--green)]">
                {formatEur(draft.amount)}
              </strong>
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(500, Math.round(preview.maxSafe))}
              step={10}
              value={draft.amount}
              onChange={(e) => draft.setAmount(Number(e.target.value))}
              className="w-full accent-teal-500"
            />
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
              {[
                { label: "5 % · Prudent", pct: 5 },
                { label: "10 % · Équilibré", pct: 10 },
                { label: "15 % · Ambitieux", pct: 15 },
              ].map((preset) => (
                <button
                  key={preset.pct}
                  type="button"
                  onClick={() => draft.setPercent(preset.pct)}
                  className={`rounded-[11px] border py-2 transition active:scale-95 ${
                    draft.percent === preset.pct
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between text-[13px] tabular-nums">
              <span className="text-[var(--text-secondary)]">Pourcentage des rentrées</span>
              <strong className="text-[16px] text-[var(--green)]">{draft.percent} %</strong>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              step={1}
              value={draft.percent}
              onChange={(e) => draft.setPercent(Number(e.target.value))}
              className="w-full accent-teal-500"
            />
          </div>
        )}

        {/* Impact en direct sur l'année (aligné avec la projection 12 mois) */}
        <div className="grid grid-cols-2 gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] p-3 text-[12px] tabular-nums">
          <div>
            <p className="text-[var(--text-secondary)]">Épargne sur 12 mois</p>
            <p className="mt-0.5 text-[15px] font-bold text-[var(--green)]">
              +{formatEur(preview.annualProjection)}
            </p>
            <p className="text-[10px] text-[var(--text-muted)]">
              Calculée mois par mois ({preview.rate} % ce mois)
            </p>
          </div>
          <div className="border-l border-[var(--border-subtle)] pl-3">
            <p className="text-[var(--text-secondary)]">
              Reste à vivre ({data.accounts.find((a) => a.role === "daily")?.name ?? "Compte quotidien"})
            </p>
            <p className="mt-0.5 text-[15px] font-bold text-[var(--blue)]">
              {formatEur(preview.livingLeft)}
            </p>
            <p className="text-[10px] text-[var(--text-muted)]">
              {preview.exceedsBudget
                ? "Plafonné à ton disponible"
                : preview.livingLeft <= 0
                  ? "Plus rien pour vivre"
                  : draft.mode === "smart" && preview.livingLeft < draft.floor
                  ? "Sous ton plancher"
                  : preview.cappedByFloor
                  ? "Plancher protégé"
                  : "Équilibre sain"}
            </p>
          </div>
        </div>
      </div>

      {children}

      <button
        type="submit"
        className="apple-btn-primary w-full rounded-[15px] py-3 text-[14px] font-semibold"
      >
        Enregistrer mes préférences
      </button>
    </form>
  );
}
