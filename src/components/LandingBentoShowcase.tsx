"use client";

import { useState } from "react";
import {
  ArrowDownLeft,
  CalendarRange,
  CheckCircle2,
  Landmark,
  RotateCcw,
  TrendingDown,
  Wallet,
} from "lucide-react";

export function LandingBentoShowcase() {
  // Micro-interaction Carte 1 : simuler le paiement d'une facture fixe
  const [billPaid, setBillPaid] = useState(false);

  // Micro-interaction Carte 2 : simuler un rapatriement 1 clic avec Annuler
  const [repatriated, setRepatriated] = useState(false);

  const bankSolde = billPaid ? 1090 : 1240;
  const remainingFixes = billPaid ? 130 : 280;
  const trueAvailable = 751; // Reste constant ! C'est exactement la magie d'Ankora.

  return (
    <section id="en-pratique" className="space-y-6">
      <div className="max-w-2xl">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-strong)]">
          Conçu comme un instrument de précision
        </p>
        <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight sm:text-[36px]">
          Tout ton budget belge,{" "}
          <span className="ankora-title-gradient">lisible en une seconde.</span>
        </h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
          Pas de graphiques gadget ni de jargon comptable : quatre mécanismes concrets qui
          suppriment la charge mentale du quotidien.
        </p>
      </div>

      {/* Grille Bento asymétrique */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* CARTE 1 (Large 7 cols) : Disponible réel & étanchéité par compte */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold text-teal-300">
                <Wallet className="h-3.5 w-3.5" /> Multi-comptes étanches
              </span>
              <button
                type="button"
                onClick={() => setBillPaid((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold text-white transition hover:border-teal-400/50 active:scale-95"
              >
                {billPaid ? (
                  <>
                    <RotateCcw className="h-3 w-3 text-teal-300" /> Revenir avant le prélèvement
                  </>
                ) : (
                  <>Simuler l&apos;assurance (−150 €)</>
                )}
              </button>
            </div>

            <h3 className="mt-4 text-[20px] font-bold tracking-tight">
              Une facture tombe ? Ton vrai disponible ne bouge pas d&apos;un euro.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              Parce qu&apos;Ankora avait déjà déduit cette facture de ton disponible. Essaie le
              bouton ci-dessus : le solde bancaire baisse, mais ta sérénité reste intacte.
            </p>
          </div>

          {/* Artefact UI vivant */}
          <div className="mt-5 rounded-[20px] border border-white/10 bg-black/35 p-4 tabular-nums">
            <div className="grid grid-cols-3 gap-2.5 text-center sm:text-left">
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
                <p className="text-[10.5px] text-slate-400">Solde banque</p>
                <p className="mt-1 text-[18px] font-bold text-white transition-all">
                  {bankSolde.toLocaleString("fr-BE")} €
                </p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
                <p className="text-[10.5px] text-slate-400">Fixes à venir</p>
                <p className="mt-1 text-[18px] font-bold text-rose-400 transition-all">
                  − {remainingFixes} €
                </p>
              </div>
              <div className="rounded-2xl border border-teal-400/35 bg-teal-500/12 p-3">
                <p className="text-[10.5px] font-semibold text-teal-300">Disponible réel</p>
                <p className="mt-1 text-[18px] font-bold text-white">{trueAvailable} €</p>
              </div>
            </div>

            <div className="mt-3.5">
              <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="bg-teal-400 transition-all duration-500"
                  style={{ width: `${Math.round((trueAvailable / bankSolde) * 100)}%` }}
                />
                <div
                  className="bg-rose-400/80 transition-all duration-500"
                  style={{ width: `${Math.round((remainingFixes / bankSolde) * 100)}%` }}
                />
                <div className="flex-1 bg-amber-300/80" />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  {billPaid
                    ? "Assurance 150 € payée : zéro stress, tout était provisionné."
                    : "3 factures fixes attendues avant la fin du mois."}
                </span>
                <span className="font-semibold text-teal-300">Stable à 751 €</span>
              </div>
            </div>
          </div>
        </article>

        {/* CARTE 2 (5 cols) : Lissage annuel & Rapatriement 1 clic */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold text-amber-300">
              <CalendarRange className="h-3.5 w-3.5" /> Lissage & Rapatriement
            </span>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight">
              Fini le choc des grosses factures annuelles.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              Taxe voiture, S.W.D.E, taxes communales : divisées par 12 toute l&apos;année, avec
              alerte 30 jours avant pour rapatrier l&apos;argent en un clic.
            </p>
          </div>

          <div className="mt-5 space-y-2.5 rounded-[20px] border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] font-semibold text-white">S.W.D.E (Décompte annuel)</p>
                <p className="text-[11px] text-slate-400">
                  {repatriated
                    ? "Provision rapatriée sur Compte Principal"
                    : "180 € / 180 € prêts · Échéance dans 21 jours"}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                  repatriated
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-400/20 text-amber-300"
                }`}
              >
                {repatriated ? "Prêt ✓" : "180 €"}
              </span>
            </div>

            <div className="h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  repatriated ? "w-full bg-emerald-400" : "w-full bg-gradient-to-r from-teal-400 to-amber-300"
                }`}
              />
            </div>

            <button
              type="button"
              onClick={() => setRepatriated((v) => !v)}
              className={`mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-semibold transition active:scale-98 ${
                repatriated
                  ? "border border-white/15 bg-white/[0.06] text-slate-200 hover:border-teal-400/40"
                  : "bg-teal-500/20 text-teal-200 ring-1 ring-teal-400/40 hover:bg-teal-500/30"
              }`}
            >
              {repatriated ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" /> Rapatrié ! (Cliquer pour annuler)
                </>
              ) : (
                <>
                  <ArrowDownLeft className="h-3.5 w-3.5" /> Tester le rapatriement 1 clic (180 €)
                </>
              )}
            </button>
          </div>
        </article>

        {/* CARTE 3 (5 cols) : Vélocité du mois & Enveloppes souples */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-300">
              <TrendingDown className="h-3.5 w-3.5" /> Vélocité & Enveloppes
            </span>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight">
              Suis ton rythme réel, jour après jour.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              Compare en un coup d&apos;œil ta vitesse de dépense à ta ligne idéale du mois, avec
              des enveloppes souples (courses, restos, abonnements IA).
            </p>
          </div>

          {/* Courbe SVG fluide de vélocité */}
          <div className="mt-5 rounded-[20px] border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-white">Rythme du mois · Jour 18</span>
              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-300">
                −12 % sous le plafond
              </span>
            </div>

            <svg
              viewBox="0 0 320 112"
              className="mt-3 h-28 w-full overflow-visible"
              aria-label="Courbe de vélocité budgétaire mensuelle"
            >
              <defs>
                <linearGradient id="ankoraVelocityFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
                </linearGradient>
              </defs>
              {/* Ligne repère idéale en pointillés */}
              <line
                x1="8"
                y1="96"
                x2="312"
                y2="16"
                stroke="rgba(148,163,184,0.35)"
                strokeWidth="1.5"
                strokeDasharray="4 5"
              />
              {/* Aire sous la courbe réelle */}
              <path
                d="M 8 96 C 48 88, 78 82, 112 72 C 145 62, 174 56, 206 46 L 206 100 L 8 100 Z"
                fill="url(#ankoraVelocityFill)"
              />
              {/* Courbe réelle */}
              <path
                d="M 8 96 C 48 88, 78 82, 112 72 C 145 62, 174 56, 206 46"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* Point lumineux Jour 18 */}
              <circle cx="206" cy="46" r="8" fill="rgba(45,212,191,0.22)" />
              <circle cx="206" cy="46" r="4.5" fill="#2dd4bf" stroke="#07090d" strokeWidth="2" />
              <text x="8" y="110" fill="#64748b" fontSize="9.5">
                Jour 1
              </text>
              <text x="190" y="110" fill="#2dd4bf" fontSize="9.5" fontWeight="600">
                Jour 18
              </text>
              <text x="278" y="110" fill="#64748b" fontSize="9.5">
                Jour 30
              </text>
            </svg>
          </div>
        </article>

        {/* CARTE 4 (Large 7 cols) : Spécial Belgique — SPF Finances & Tax-on-web */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-7">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              <Landmark className="h-3.5 w-3.5" /> 100 % adapté à la Belgique
            </span>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight">
              Plans SPF Finances & déductions Tax-on-web intégrés d&apos;origine.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
              Les apps américaines ignorent la réalité fiscale belge. Ankora gère tes plans
              d&apos;apurement modulables (avec alerte de renégociation 45 jours avant) et prépare
              tes postes déductibles belges au fil de l&apos;année.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-[18px] border border-white/10 bg-black/35 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Plan SPF modulable
              </p>
              <p className="mt-1 text-[14px] font-bold text-white">Échéancier en 2 phases</p>
              <div className="mt-3 space-y-2 text-[11.5px]">
                <div className="flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-1.5">
                  <span className="text-slate-300">Phase 1 · En cours</span>
                  <strong className="tabular-nums text-white">120 €/mois</strong>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-1.5">
                  <span className="text-amber-200">Rappel révision</span>
                  <strong className="text-amber-300">J−45 auto</strong>
                </div>
              </div>
            </div>

            <div className="rounded-[18px] border border-white/10 bg-black/35 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Suivi Tax-on-web 2026
              </p>
              <p className="mt-1 text-[14px] font-bold text-white">Déductions belges prêtes</p>
              <ul className="mt-2.5 space-y-1.5 text-[11.5px] text-slate-300">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Pension alimentaire (taux 2026 : 60 %)
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Épargne-pension, titres-services & dons
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Frais de garde & assurances
                </li>
              </ul>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
