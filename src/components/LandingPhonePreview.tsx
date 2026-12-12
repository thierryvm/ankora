"use client";

import { useState } from "react";
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle2,
  CreditCard,
  Landmark,
  LayoutGrid,
  Plus,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { AnkoraLogoMark } from "./AnkoraLogo";

type PhoneTab = "overview" | "accounts" | "smoothing" | "spf" | "quick";

export function LandingPhonePreview() {
  const [activeTab, setActiveTab] = useState<PhoneTab>("overview");
  const [dayMode, setDayMode] = useState<"start" | "mid">("start");

  // Chiffres d'illustration réalistes (aucune donnée personnelle)
  const scenario =
    dayMode === "start"
      ? {
          dateLabel: "6 du mois",
          bankBalance: "1 240,00 €",
          billsLeft: "− 280,00 €",
          billsCount: "3 factures à venir",
          smoothing: "− 59,00 €",
          savings: "− 150,00 €",
          available: "751,00 €",
          mainAvail: "535,91 €",
          revolutAvail: "215,09 €",
          transferAmount: "209 €",
        }
      : {
          dateLabel: "18 du mois",
          bankBalance: "712,40 €",
          billsLeft: "− 64,00 €",
          billsCount: "1 facture restante",
          smoothing: "0,00 €",
          savings: "Déjà viré ✓",
          available: "648,40 €",
          mainAvail: "482,10 €",
          revolutAvail: "166,30 €",
          transferAmount: "Viré ✓",
        };

  return (
    <div className="ankora-phone-stage relative mx-auto w-full max-w-[360px] select-none lg:max-w-[388px]">
      {/* Halo atmosphérique vivant derrière le téléphone */}
      <div
        aria-hidden="true"
        className="ankora-halo-pulse pointer-events-none absolute -inset-10 rounded-full bg-[radial-gradient(circle_at_35%_25%,rgba(20,184,166,0.38),transparent_58%),radial-gradient(circle_at_75%_75%,rgba(10,132,255,0.28),transparent_56%)] blur-2xl"
      />

      {/* Pilule d'alerte lissage ancrée proprement au-dessus du téléphone (zéro chevauchement) */}
      <div className="relative z-20 mb-3 flex items-center justify-between gap-2.5 rounded-2xl border border-teal-400/25 bg-[#0d1218]/92 px-3.5 py-2 shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
            <BellRing className="h-3.5 w-3.5" />
          </span>
          <p className="truncate text-[11px] text-slate-200">
            <strong className="text-white">J−21 · Assurance auto :</strong>{" "}
            <span className="font-semibold text-teal-300">540 €</span> déjà prêts en épargne
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3 w-3" /> Privé
        </span>
      </div>

      {/* Châssis iPhone Titane droit et fidèle à l'application réelle */}
      <div className="ankora-phone-tilt ankora-phone-chassis relative z-10 rounded-[46px] p-[10px]">
        <div className="relative overflow-hidden rounded-[37px] border border-white/10 bg-[#07090d]">
          {/* Barre de statut iOS + Dynamic Island */}
          <div className="flex items-center justify-between px-6 pb-2 pt-3 text-[11px] font-semibold text-white/90">
            <span className="tabular-nums">09:41</span>
            <div className="h-[22px] w-[88px] rounded-full bg-black ring-1 ring-white/10" />
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="text-[10px] text-white/75">5G</span>
            </div>
          </div>

          {/* En-tête miniature Ankora V2 */}
          <div className="flex items-center justify-between px-4 pb-2.5 pt-1">
            <div className="flex items-center gap-2">
              <AnkoraLogoMark className="h-7 w-7 shrink-0" />
              <div>
                <p className="text-[12.5px] font-bold leading-none text-white">Bonjour Camille</p>
                <p className="mt-0.5 text-[9.5px] text-slate-400">
                  Synchronisé · Espace chiffré
                </p>
              </div>
            </div>
            <span className="rounded-full border border-teal-400/30 bg-teal-400/10 px-2 py-0.5 text-[9.5px] font-semibold text-teal-300">
              {scenario.dateLabel}
            </span>
          </div>

          {/* Contenu dynamique selon l'onglet choisi */}
          <div className="min-h-[378px] px-3.5 pb-3 pt-1">
            {activeTab === "overview" && (
              <div className="animate-tab space-y-2.5">
                {/* Switch interactif 1er / 18 du mois */}
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1 text-[10.5px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setDayMode("start")}
                    className={`rounded-lg py-1.5 transition ${
                      dayMode === "start"
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Le 6 (avant fixes)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDayMode("mid")}
                    className={`rounded-lg py-1.5 transition ${
                      dayMode === "mid"
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Le 18 (après fixes)
                  </button>
                </div>

                {/* Carte Hero Disponible réel */}
                <div className="rounded-[22px] border border-teal-400/30 bg-[linear-gradient(155deg,rgba(20,184,166,0.22)_0%,rgba(15,19,27,0.96)_58%,rgba(10,132,255,0.14)_100%)] p-3.5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-teal-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Disponible réel aujourd&apos;hui
                    </span>
                    <Sparkles className="h-3.5 w-3.5 text-teal-300/80" />
                  </div>
                  <p className="display-figure mt-1.5 text-[32px] font-bold leading-none text-white">
                    {scenario.available}
                  </p>
                  <p className="mt-1 text-[10.5px] text-slate-300">
                    Vraiment libre après factures & provisions
                  </p>

                  {/* Pilules comptes isolés */}
                  <div className="mt-3 grid grid-cols-2 gap-1.5 tabular-nums">
                    <div className="rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5">
                      <p className="text-[9.5px] text-slate-400">Compte Principal</p>
                      <p className="text-[12px] font-bold text-white">{scenario.mainAvail}</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/35 px-2.5 py-1.5">
                      <p className="text-[9.5px] text-slate-400">Carte Vie courante</p>
                      <p className="text-[12px] font-bold text-sky-300">{scenario.revolutAvail}</p>
                    </div>
                  </div>
                </div>

                {/* Cascade de calcul */}
                <div className="space-y-1.5 rounded-[18px] border border-white/10 bg-white/[0.035] p-3 text-[11.5px] tabular-nums">
                  <div className="flex items-center justify-between text-slate-300">
                    <span>Solde lu à la banque</span>
                    <strong className="text-white">{scenario.bankBalance}</strong>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>{scenario.billsCount}</span>
                    <span className="font-semibold text-rose-400">{scenario.billsLeft}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Provisions lissées</span>
                    <span className="font-semibold text-amber-300">{scenario.smoothing}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Épargne libre & projets</span>
                    <span className="font-semibold text-emerald-400">{scenario.savings}</span>
                  </div>
                </div>

                {/* Mini carte virement conseillé */}
                <div className="flex items-center justify-between rounded-[16px] border border-emerald-400/25 bg-emerald-500/10 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <ArrowRightLeft className="h-3.5 w-3.5 text-emerald-300" />
                    <div>
                      <p className="text-[11px] font-semibold text-white">Principal → Épargne</p>
                      <p className="text-[9.5px] text-emerald-200/80">Lissage + Fonds d&apos;urgence</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-400/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 tabular-nums">
                    {scenario.transferAmount}
                  </span>
                </div>
              </div>
            )}

            {activeTab === "accounts" && (
              <div className="animate-tab space-y-2.5">
                <p className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  3 comptes isolés · Zéro mélange
                </p>

                {/* Carte 1 : Compte Principal */}
                <div className="rounded-[20px] border border-teal-400/30 bg-[linear-gradient(135deg,#0f3b3b_0%,#0b1922_100%)] p-3.5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-teal-200">
                      Banque Principale · Fixes
                    </span>
                    <CreditCard className="h-4 w-4 text-teal-300/80" />
                  </div>
                  <p className="display-figure mt-2 text-[24px] font-bold text-white">1 240,00 €</p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="font-mono text-slate-300/80">BE48 •••• •••• 3910</span>
                    <span className="rounded-full bg-teal-400/20 px-2 py-0.5 font-semibold text-teal-200">
                      Libre : 535,91 €
                    </span>
                  </div>
                </div>

                {/* Carte 2 : Épargne & Provisions */}
                <div className="rounded-[20px] border border-emerald-400/25 bg-[linear-gradient(135deg,#0f2f24_0%,#0c1718_100%)] p-3.5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-emerald-200">
                      Épargne · Lissage & Projets
                    </span>
                    <Wallet className="h-4 w-4 text-emerald-300/80" />
                  </div>
                  <p className="display-figure mt-2 text-[24px] font-bold text-white">2 480,00 €</p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="text-slate-300">Provisions : 600 €</span>
                    <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 font-semibold text-emerald-200">
                      Projets : 1 880 €
                    </span>
                  </div>
                </div>

                {/* Carte 3 : Vie courante */}
                <div className="rounded-[20px] border border-sky-400/25 bg-[linear-gradient(135deg,#102542_0%,#0b1322_100%)] p-3.5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-sky-200">
                      Carte Vie courante
                    </span>
                    <span className="text-[10px] font-semibold text-sky-300">Enveloppes</span>
                  </div>
                  <p className="display-figure mt-2 text-[24px] font-bold text-white">215,09 €</p>
                  <div className="mt-2 flex items-center justify-between text-[10px]">
                    <span className="text-slate-300">Courses · Sorties · IA</span>
                    <span className="text-sky-300 font-semibold">100 % libre</span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "smoothing" && (
              <div className="animate-tab space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                    Lissage annuel (59 €/mois)
                  </p>
                  <span className="text-[10px] font-semibold text-amber-300">Alerte J-30</span>
                </div>

                {[
                  {
                    name: "Assurance auto (annuelle)",
                    saved: "450 €",
                    target: "540 €",
                    pct: 83,
                    badge: "Dans 21 jours · Rapatrier",
                    badgeClass: "bg-amber-400/15 text-amber-300 border-amber-400/30",
                    barClass: "from-amber-400 to-orange-400",
                  },
                  {
                    name: "Décompte eau & énergie",
                    saved: "160 €",
                    target: "240 €",
                    pct: 67,
                    badge: "+20 €/mois · En cours",
                    badgeClass: "bg-teal-400/15 text-teal-300 border-teal-400/30",
                    barClass: "from-teal-400 to-cyan-400",
                  },
                  {
                    name: "Taxe locale / Entretien",
                    saved: "190 €",
                    target: "190 €",
                    pct: 100,
                    badge: "100 % prêt ✓",
                    badgeClass: "bg-emerald-400/15 text-emerald-300 border-emerald-400/30",
                    barClass: "from-emerald-400 to-teal-300",
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="rounded-[18px] border border-white/10 bg-white/[0.04] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12px] font-semibold text-white">{item.name}</p>
                      <span className="text-[11px] font-bold tabular-nums text-slate-200">
                        {item.saved} <span className="text-slate-500">/ {item.target}</span>
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${item.barClass}`}
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${item.badgeClass}`}
                      >
                        {item.badge}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">{item.pct}%</span>
                    </div>
                  </div>
                ))}

                <div className="rounded-[15px] border border-teal-400/20 bg-teal-500/10 px-3 py-2 text-[10.5px] text-teal-200">
                  En 1 clic, tu rapatries la provision vers ton compte principal — avec bouton{" "}
                  <strong>Annuler</strong> permanent.
                </div>
              </div>
            )}

            {activeTab === "spf" && (
              <div className="animate-tab space-y-2.5">
                <p className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Engagements &amp; Impôts · Option Belgique
                </p>

                <div className="rounded-[20px] border border-amber-400/25 bg-[linear-gradient(150deg,rgba(245,158,11,0.14)_0%,rgba(16,19,26,0.95)_70%)] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold text-white">
                      Plan d&apos;apurement SPF
                    </span>
                    <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[9.5px] font-semibold text-amber-300">
                      Renégociable
                    </span>
                  </div>
                  <p className="mt-1 text-[10.5px] text-slate-300">
                    Phase 1 : <strong className="text-white">120 €/mois</strong> · Rappel révision
                    45 j avant
                  </p>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <div className="h-2 flex-1 rounded-full bg-emerald-400" />
                    <div className="h-2 flex-1 rounded-full bg-emerald-400" />
                    <div className="h-2 flex-1 rounded-full bg-amber-400" />
                    <div className="h-2 flex-1 rounded-full bg-white/15" />
                  </div>
                </div>

                <div className="rounded-[18px] border border-white/10 bg-white/[0.04] p-3">
                  <p className="text-[11px] font-semibold text-white">
                    Déductions Tax-on-web 2026
                  </p>
                  <div className="mt-2 space-y-1.5 text-[11px] tabular-nums">
                    {[
                      { label: "Pension alimentaire (60 %)", val: "1 800 €" },
                      { label: "Épargne-pension", val: "1 050 €" },
                      { label: "Titres-services & dons", val: "420 €" },
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-slate-300">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          {row.label}
                        </span>
                        <strong className="text-white">{row.val}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-[15px] border border-sky-400/20 bg-sky-500/10 px-3 py-2 text-[10.5px] text-sky-200">
                  Tout est déjà classé par catégorie fiscale belge pour ta déclaration annuelle.
                </div>
              </div>
            )}

            {activeTab === "quick" && (
              <div className="animate-tab space-y-2.5">
                <p className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Nouvelle opération · Saisie 3 sec
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1 text-[10px] font-semibold">
                  <span className="rounded-lg bg-teal-500/25 py-1 text-center text-teal-200 ring-1 ring-teal-400/40">
                    Dépense
                  </span>
                  <span className="py-1 text-center text-slate-400">Rentrée</span>
                  <span className="py-1 text-center text-slate-400">Virement</span>
                </div>
                <div className="rounded-[20px] border border-teal-400/30 bg-[linear-gradient(155deg,rgba(20,184,166,0.18)_0%,rgba(15,19,27,0.96)_65%)] p-4 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-teal-300">
                    Montant de la dépense
                  </p>
                  <p className="display-figure mt-1 text-[32px] font-bold text-white">34,50 €</p>
                  <p className="mt-1 text-[10.5px] text-slate-300">
                    Carrefour · Catégorie auto : <strong className="text-teal-300">Courses</strong>
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-semibold">
                  {["Courses", "Carburant", "Restos", "Maison"].map((cat, idx) => (
                    <div
                      key={cat}
                      className={`rounded-xl border px-2.5 py-2 text-center ${
                        idx === 0
                          ? "border-teal-400/45 bg-teal-500/20 text-teal-200"
                          : "border-white/10 bg-white/[0.04] text-slate-300"
                      }`}
                    >
                      {cat}
                    </div>
                  ))}
                </div>
                <div className="apple-btn-primary rounded-xl py-2 text-center text-[11px] font-semibold">
                  Enregistrer sur Carte Vie courante
                </div>
              </div>
            )}
          </div>

          {/* Dock iOS interactif fidèle à la vraie application Ankora (4 onglets + bouton central +) */}
          <div className="px-3 pb-3 pt-1">
            <div className="grid grid-cols-5 items-center gap-0.5 rounded-[24px] border border-white/15 bg-[#12151d]/95 px-1.5 py-1.5 shadow-xl backdrop-blur-xl">
              {[
                { id: "overview" as const, label: "Accueil", icon: LayoutGrid },
                { id: "smoothing" as const, label: "Factures", icon: ReceiptText },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-[16px] py-1.5 text-[9.5px] font-semibold transition ${
                      active
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/40"
                        : "text-slate-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <tab.icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              {/* Bouton central + fidèle au dock Ankora */}
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  aria-label="Aperçu nouvelle opération"
                  onClick={() => setActiveTab((prev) => (prev === "quick" ? "overview" : "quick"))}
                  className={`apple-btn-primary flex h-8 w-8 items-center justify-center rounded-full border border-white/30 transition ${
                    activeTab === "quick" ? "scale-105 ring-2 ring-teal-300/60" : ""
                  }`}
                >
                  <Plus className="h-4 w-4 stroke-[2.6]" />
                </button>
              </div>

              {[
                { id: "accounts" as const, label: "Comptes", icon: Wallet },
                { id: "spf" as const, label: "Impôts", icon: Landmark },
              ].map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-col items-center justify-center gap-0.5 rounded-[16px] py-1.5 text-[9.5px] font-semibold transition ${
                      active
                        ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/40"
                        : "text-slate-400 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <tab.icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
            {/* Barre Home iPhone */}
            <div className="mx-auto mt-2.5 h-1 w-24 rounded-full bg-white/25" />
          </div>
        </div>
      </div>

      {/* Indice discret sous l'iPhone */}
      <p className="mt-3 text-center text-[11.5px] font-medium text-[var(--text-muted)]">
        Aperçu vivant · Clique sur les onglets dans le téléphone pour explorer
      </p>
    </div>
  );
}
