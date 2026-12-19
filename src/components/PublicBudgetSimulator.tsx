"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Minus, Plus } from "lucide-react";

const PRESETS = [
  { id: "solo", label: "Solo · 2\u00A0100\u00A0€", income: 2100, fixed: 1200, annual: 600, floor: 600 },
  { id: "standard", label: "Standard · 2\u00A0600\u00A0€", income: 2600, fixed: 1450, annual: 720, floor: 600 },
  { id: "confort", label: "Confort · 3\u00A0200\u00A0€", income: 3200, fixed: 1650, annual: 960, floor: 700 },
  { id: "couple", label: "Couple · 4\u00A0400\u00A0€", income: 4400, fixed: 2250, annual: 1320, floor: 1000 },
];

function fmtEur(n: number): string {
  return new Intl.NumberFormat("fr-BE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  })
    .format(n)
    .replace(/\u202F/g, "\u00A0")
    .replace(/ €/g, "\u00A0€");
}

function largestRemainder3(a: number, b: number, c: number): [number, number, number] {
  const total = a + b + c;
  if (total <= 0) return [0, 0, 0];
  const raw = [(a / total) * 100, (b / total) * 100, (c / total) * 100];
  const floors = raw.map((v) => Math.floor(v));
  const rem = 100 - (floors[0] + floors[1] + floors[2]);
  const order = raw
    .map((v, i) => ({ i, frac: v - floors[i] }))
    .sort((x, y) => y.frac - x.frac);
  for (let k = 0; k < rem; k++) floors[order[k % 3].i] += 1;
  return [floors[0], floors[1], floors[2]];
}

export function PublicBudgetSimulator() {
  const [income, setIncome] = useState(2600);
  const [fixed, setFixed] = useState(1450);
  const [annual, setAnnual] = useState(720);
  const [floor, setFloor] = useState(600);

  const calc = useMemo(() => {
    const safeIncome = Math.max(500, income);
    const safeFixed = Math.max(0, Math.min(safeIncome, fixed));
    const smoothed = Math.round(Math.max(0, annual) / 12);
    const afterCommitted = Math.max(0, safeIncome - safeFixed - smoothed);
    const target20 = afterCommitted * 0.2;
    const maxAboveFloor = Math.max(0, afterCommitted - floor);
    const freeSavings =
      afterCommitted <= floor ? 0 : Math.max(0, Math.floor(Math.min(target20, maxAboveFloor) / 5) * 5);
    const cappedByFloor = afterCommitted > 0 && maxAboveFloor < target20;
    const living = Math.max(0, afterCommitted - freeSavings);
    const perDay = Math.round(living / 30);
    const transferSavings = smoothed + freeSavings;
    const [pctNeeds, pctWants, pctSave] = largestRemainder3(
      safeFixed + smoothed,
      living,
      freeSavings
    );
    return {
      safeIncome,
      safeFixed,
      smoothed,
      afterCommitted,
      freeSavings,
      cappedByFloor,
      living,
      perDay,
      transferSavings,
      annualFreeSavings: freeSavings * 12,
      pctNeeds,
      pctWants,
      pctSave,
    };
  }, [income, fixed, annual, floor]);

  const parseNum = (raw: string, min: number, max: number) => {
    const digits = raw.replace(/[^\d]/g, "");
    if (!digits) return min;
    const parsed = Number.parseInt(digits, 10);
    return Number.isFinite(parsed) ? Math.min(max, Math.max(0, parsed)) : min;
  };

  return (
    <section className="apple-card space-y-6 border-teal-400/25 p-5 sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-teal-300">
            Calculateur en direct · 100 % local dans ton navigateur
          </p>
          <h2 className="mt-1 text-[20px] font-bold text-white">
            Teste tes propres montants mensuels et annuels
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => {
            const active =
              income === p.income && fixed === p.fixed && annual === p.annual && floor === p.floor;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setIncome(p.income);
                  setFixed(p.fixed);
                  setAnnual(p.annual);
                  setFloor(p.floor);
                }}
                className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition ${
                  active
                    ? "bg-teal-500/25 text-teal-200 ring-1 ring-teal-400/50"
                    : "border border-white/12 bg-white/[0.04] text-slate-300 hover:text-white"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Contrôles */}
        <div className="space-y-3 lg:col-span-6">
          {[
            {
              id: "income",
              label: "Rentrées mensuelles nettes",
              hint: "Salaire, mutuelle, indemnités ou revenus cumulés",
              value: income,
              min: 500,
              max: 10000,
              step: 100,
              setter: setIncome,
              color: "#30d158",
            },
            {
              id: "fixed",
              label: "Factures fixes mensuelles",
              hint: "Loyer ou crédit, énergie, télécom, assurances mensuelles",
              value: fixed,
              min: 0,
              max: 8000,
              step: 50,
              setter: setFixed,
              color: "#94a3b8",
            },
            {
              id: "annual",
              label: "Grosses factures annuelles (total / an)",
              hint: "Assurance, eau, taxe voiture, poubelles, entretien… divisées par 12",
              value: annual,
              min: 0,
              max: 6000,
              step: 60,
              setter: setAnnual,
              color: "#14b8a6",
            },
            {
              id: "floor",
              label: "Plancher vie courante protégé",
              hint: "Minimum mensuel garanti avant toute épargne libre",
              value: floor,
              min: 300,
              max: 2500,
              step: 50,
              setter: setFloor,
              color: "#38bdf8",
            },
          ].map((c) => (
            <div key={c.id} className="rounded-[18px] border border-white/10 bg-[#0b0e14]/90 p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <label
                    htmlFor={`pub-sim-${c.id}`}
                    className="flex items-center gap-2 text-[13.5px] font-semibold text-white"
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                    {c.label}
                  </label>
                  <p className="mt-0.5 text-[11px] text-slate-400">{c.hint}</p>
                </div>
                <div className="flex shrink-0 items-center justify-end gap-1.5">
                  <button
                    type="button"
                    aria-label={`Diminuer ${c.label}`}
                    onClick={() => c.setter((v) => Math.max(c.min, v - c.step))}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <div className="relative flex items-center">
                    <input
                      id={`pub-sim-${c.id}`}
                      type="text"
                      inputMode="numeric"
                      value={c.value}
                      onChange={(e) => c.setter(parseNum(e.target.value, c.min, c.max))}
                      className="w-[86px] rounded-xl border border-white/15 bg-black/50 py-1.5 pl-2.5 pr-6 text-right text-[14.5px] font-bold tabular-nums text-white"
                    />
                    <span className="pointer-events-none absolute right-2.5 text-[12.5px] text-slate-400">
                      €
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Augmenter ${c.label}`}
                    onClick={() => c.setter((v) => Math.min(c.max, v + c.step))}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                aria-label={`Ajuster ${c.label}`}
                min={c.min}
                max={c.max}
                step={c.step}
                value={Math.min(c.max, Math.max(c.min, c.value))}
                onChange={(e) => c.setter(Number(e.target.value))}
                className="ankora-range mt-3 w-full"
              />
            </div>
          ))}
        </div>

        {/* Résultats */}
        <div className="flex flex-col justify-between space-y-4 rounded-[22px] border border-white/12 bg-[#0a0d13]/95 p-5 lg:col-span-6">
          <div className="space-y-4">
            <div className="rounded-[18px] border border-teal-400/35 bg-teal-500/10 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                Ton vrai reste à vivre libre
              </p>
              <p className="display-figure mt-1 text-[38px] font-extrabold leading-none text-white">
                {fmtEur(calc.living)}
              </p>
              <p className="mt-1.5 text-[13px] font-semibold text-sky-300 tabular-nums">
                Soit {fmtEur(calc.perDay)} / jour libre pour tes courses et sorties
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 tabular-nums">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
                <p className="text-[10.5px] text-slate-400">1. Principal (Fixes)</p>
                <p className="mt-0.5 text-[16px] font-bold text-white">{fmtEur(calc.safeFixed)}</p>
              </div>
              <div className="rounded-2xl border border-teal-400/30 bg-teal-500/10 p-3">
                <p className="text-[10.5px] font-semibold text-teal-300">2. Épargne &amp; Lissage</p>
                <p className="mt-0.5 text-[16px] font-bold text-white">
                  {fmtEur(calc.transferSavings)}
                </p>
                <p className="text-[10px] text-teal-200/80">
                  {fmtEur(calc.smoothed)} liss. + {fmtEur(calc.freeSavings)} libre
                </p>
              </div>
              <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3">
                <p className="text-[10.5px] font-semibold text-sky-300">3. Épargne libre / an</p>
                <p className="mt-0.5 text-[16px] font-bold text-white">
                  {fmtEur(calc.annualFreeSavings)}
                </p>
                <p className="text-[10px] text-sky-200/80">hors provisions lissées</p>
              </div>
            </div>

            {calc.cappedByFloor && (
              <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[12px] text-amber-200">
                Ton plancher de {fmtEur(floor)} a automatiquement plafonné la règle des 20 % afin de
                préserver ton confort quotidien.
              </p>
            )}

            {/* Équilibre 50 / 30 / 20 exactement égal à 100 % */}
            <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-white">Répartition 50 / 30 / 20</span>
                <span className="text-[11px] text-slate-400">Total : 100 %</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-white/10">
                <div style={{ width: `${calc.pctNeeds}%` }} className="bg-slate-400 transition-all" />
                <div style={{ width: `${calc.pctWants}%` }} className="bg-sky-400 transition-all" />
                <div style={{ width: `${calc.pctSave}%` }} className="bg-emerald-400 transition-all" />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div>
                  <span className="text-slate-400">Essentiels</span>
                  <p className="font-bold text-slate-200">{calc.pctNeeds} % (cible 50 %)</p>
                </div>
                <div>
                  <span className="text-slate-400">Vie courante</span>
                  <p className="font-bold text-sky-300">{calc.pctWants} % (cible 30 %)</p>
                </div>
                <div>
                  <span className="text-slate-400">Épargne</span>
                  <p className="font-bold text-emerald-300">{calc.pctSave} % (cible 20 %)</p>
                </div>
              </div>
            </div>
          </div>

          <Link
            href="/bienvenue"
            className="apple-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-[13.5px] font-semibold"
          >
            Enregistrer ce plan gratuitement dans Ankora <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}
