"use client";

import { useState } from "react";
import {
  Activity,
  ArrowDownLeft,
  CalendarRange,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  RotateCcw,
  Sliders,
  TrendingDown,
  Wallet,
} from "lucide-react";

const PROJECTION_BARS = [
  { m: "Jan", h: 66, free: 620, alert: false },
  { m: "Fév", h: 72, free: 650, alert: true },
  { m: "Mar", h: 64, free: 610, alert: false },
  { m: "Avr", h: 76, free: 680, alert: true },
  { m: "Mai", h: 82, free: 740, alert: false },
  { m: "Juin", h: 85, free: 760, alert: false },
  { m: "Juil", h: 78, free: 710, alert: false },
  { m: "Août", h: 80, free: 725, alert: true },
  { m: "Sep", h: 70, free: 640, alert: false },
  { m: "Oct", h: 74, free: 675, alert: false },
  { m: "Nov", h: 84, free: 755, alert: false },
  { m: "Déc", h: 90, free: 810, alert: true },
];

const SUPPORTED_BANKS = [
  "Revolut",
  "N26",
  "Wise",
  "Belfius",
  "BNP Paribas",
  "ING",
  "BoursoBank",
  "Crédit Agricole",
  "CBC / KBC",
];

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
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-teal-300">
          Conçu comme un instrument de précision
        </p>
        <h2 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-white sm:text-[36px]">
          Tout ton budget francophone,{" "}
          <span className="ankora-title-gradient">lisible en une seconde.</span>
        </h2>
        <p className="mt-2 text-[14.5px] leading-relaxed text-slate-300">
          Ankora remplace les tableurs complexes et les apps bancaires trop tardives par six
          mécanismes concrets, modulaires et immédiatement compréhensibles.
        </p>
      </div>

      {/* Grille Bento asymétrique 6 cartes */}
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

            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Une facture tombe ? Ton vrai disponible ne bouge pas d&apos;un euro.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              Ankora déduit à l&apos;avance tes factures fixes encore attendues avant la fin du mois.
              Teste le bouton ci-dessus : le solde bancaire baisse, mais ton vrai disponible reste
              stable à l&apos;euro près.
            </p>
          </div>

          {/* Artefact UI vivant */}
          <div className="mt-5 rounded-[20px] border border-white/10 bg-black/35 p-4 tabular-nums">
            <div className="grid grid-cols-3 gap-2.5 text-center sm:text-left">
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-3">
                <p className="text-[10.5px] text-slate-400">Solde banque</p>
                <p className="mt-1 text-[18px] font-bold text-white transition-all">
                  {bankSolde.toLocaleString("fr-FR")} €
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
            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Fini le choc des grosses factures annuelles.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              Assurance auto, eau, impôts, taxe voiture ou entretien : chaque grosse échéance est
              divisée par 12 toute l&apos;année, avec alerte 30 jours avant pour rapatrier le montant
              en un clic.
            </p>
          </div>

          <div className="mt-5 space-y-2.5 rounded-[20px] border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[13px] font-semibold text-white">Assurance auto (annuelle)</p>
                <p className="text-[11px] text-slate-400">
                  {repatriated
                    ? "Provision rapatriée sur Compte Principal"
                    : "540 € / 540 € prêts · Échéance dans 21 jours"}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                  repatriated
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-400/20 text-amber-300"
                }`}
              >
                {repatriated ? "Prêt ✓" : "540 €"}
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
                  <ArrowDownLeft className="h-3.5 w-3.5" /> Tester le rapatriement 1 clic (540 €)
                </>
              )}
            </button>
          </div>
        </article>

        {/* CARTE 3 (6 cols) : Projection 12 mois, Santé 50/30/20 & Épargne intelligente */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <Activity className="h-3.5 w-3.5" /> Projection 12 mois & Santé
              </span>
              <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300 tabular-nums">
                Score 86 / 100
              </span>
            </div>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Anticipe toute ton année mois par mois, sans jamais toucher ton plancher.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              Visualise tes 12 prochains mois, ton diagnostic de santé budgétaire (score sur 100 et
              règle 50/30/20) et une épargne intelligente qui protège toujours ton plancher de vie
              courante.
            </p>
          </div>

          <div className="mt-5 space-y-3 rounded-[20px] border border-white/10 bg-black/35 p-4">
            <div className="flex items-end justify-between gap-1.5 h-20 pt-2">
              {PROJECTION_BARS.map((bar) => (
                <div key={bar.m} className="flex flex-1 flex-col items-center gap-1">
                  <div className="relative flex h-14 w-full items-end justify-center">
                    <div
                      style={{ height: `${bar.h}%` }}
                      className={`w-full max-w-[16px] rounded-t-md transition-all ${
                        bar.alert
                          ? "bg-gradient-to-t from-teal-500/80 to-amber-300"
                          : "bg-gradient-to-t from-teal-600/70 to-teal-300/90"
                      }`}
                    />
                  </div>
                  <span className="text-[9px] font-medium text-slate-400">{bar.m}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-white/8 pt-3 text-[11px] tabular-nums">
              <div>
                <p className="text-slate-400">Fixes & Lissage</p>
                <p className="font-bold text-teal-300">49 % · Cible 50 %</p>
              </div>
              <div>
                <p className="text-slate-400">Vie courante</p>
                <p className="font-bold text-sky-300">30 % · Protégé</p>
              </div>
              <div>
                <p className="text-slate-400">Épargne libre</p>
                <p className="font-bold text-emerald-300">21 % · Cible 20 %</p>
              </div>
            </div>
          </div>
        </article>

        {/* CARTE 4 (6 cols) : Import CSV intelligent, Cartes bancaires & Modularité */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold text-indigo-300">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV & Cartes sur mesure
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
                <Sliders className="h-3 w-3 text-teal-300" /> 100 % modulaire
              </span>
            </div>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Importe tes relevés CSV en 5 secondes, sans jamais donner tes mots de passe.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              Encode tes achats au fil de l&apos;eau ou dépose un relevé CSV de ta banque : Ankora
              détecte les doublons, catégorise tes commerçants et personnalise tes cartes bancaires
              (banques belges, françaises et néobanques européennes).
            </p>
          </div>

          <div className="mt-5 space-y-3 rounded-[20px] border border-white/10 bg-black/35 p-4">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-teal-400/25 bg-teal-500/10 px-3 py-2 text-[11.5px]">
              <span className="flex items-center gap-2 font-semibold text-teal-200">
                <CreditCard className="h-4 w-4 text-teal-300" />
                releve_banque.csv · 34 opérations détectées
              </span>
              <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                0 doublon
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORTED_BANKS.map((bank) => (
                <span
                  key={bank}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-medium text-slate-300"
                >
                  {bank}
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* CARTE 5 (5 cols) : Vélocité du mois & Enveloppes souples */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-5">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-sky-300">
              <TrendingDown className="h-3.5 w-3.5" /> Vélocité & Enveloppes
            </span>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Suis ton rythme réel, jour après jour.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              Compare en un coup d&apos;œil ta vitesse de dépense à ta ligne idéale du mois, avec
              des enveloppes souples (courses, carburant, sorties, abonnements).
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
              <line
                x1="8"
                y1="96"
                x2="312"
                y2="16"
                stroke="rgba(148,163,184,0.35)"
                strokeWidth="1.5"
                strokeDasharray="4 5"
              />
              <path
                d="M 8 96 C 48 88, 78 82, 112 72 C 145 62, 174 56, 206 46 L 206 100 L 8 100 Z"
                fill="url(#ankoraVelocityFill)"
              />
              <path
                d="M 8 96 C 48 88, 78 82, 112 72 C 145 62, 174 56, 206 46"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="3"
                strokeLinecap="round"
              />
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

        {/* CARTE 6 (Large 7 cols) : Modules fiscaux belges OPTIONNELS en 1 clic */}
        <article className="ankora-bento-card flex flex-col justify-between p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                <Landmark className="h-3.5 w-3.5" /> Modules optionnels Belgique · 1 clic
              </span>
              <span className="text-[11px] font-medium text-slate-400">
                Activable / désactivable dans Profil
              </span>
            </div>
            <h3 className="mt-4 text-[20px] font-bold tracking-tight text-white">
              Résident belge ? Active SPF Finances, Tax-on-web & l&apos;auditeur PDF MyMinfin.
            </h3>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-300">
              En France, en Suisse ou au Luxembourg, ton interface reste 100 % neutre et universelle.
              Pour les résidents belges, deux modules intégrés activables en 1 clic suivent tes
              plans SPF Finances, préparent les codes Tax-on-web (Cadres VII à X) et auditent ta
              déclaration PDF MyMinfin avec export CSV/PDF.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-[18px] border border-white/10 bg-black/35 p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Option · Plan SPF modulable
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
                Option · Tax-on-web & MyMinfin
              </p>
              <p className="mt-1 text-[14px] font-bold text-white">Codes officiels & Audit PDF</p>
              <ul className="mt-2.5 space-y-1.5 text-[11.5px] text-slate-300">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Cadres VII à X (1390, 1361, 1353, 1384…)
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Audit PDF MyMinfin en mémoire vive
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  Export CSV & PDF prêt à recopier
                </li>
              </ul>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
