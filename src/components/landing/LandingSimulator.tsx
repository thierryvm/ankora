"use client";

import { useState } from "react";
import { simulateLiving, type LivingSimulationInput } from "@/lib/living-simulation";
import { BODY, CONTAINER, HEADING } from "./styles";

const CONTROLS: { key: keyof LivingSimulationInput; label: string; max: number; step: number }[] = [
  { key: "income", label: "Tes rentrées du mois", max: 10000, step: 50 },
  { key: "fixed", label: "Tes factures du mois", max: 8000, step: 50 },
  { key: "annual", label: "Tes grosses factures, sur l'année", max: 6000, step: 60 },
];

const euro = new Intl.NumberFormat("fr-BE", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

export function LandingSimulator() {
  const [values, setValues] = useState<LivingSimulationInput>({
    income: 2600,
    fixed: 1450,
    annual: 720,
  });
  const result = simulateLiving(values);
  const parts = [
    { label: "Factures du mois", value: result.bills, color: "#64748b" },
    { label: "À garder pour les grosses factures", value: result.smoothed, color: "#fcd34d" },
    { label: "Épargne conseillée", value: result.savings, color: "#38bdf8" },
  ];

  const change = (key: keyof LivingSimulationInput, max: number, raw: string) => {
    const typed = Number(raw.replace(/\D/g, "")) || 0;
    setValues((current) => ({ ...current, [key]: Math.min(max, typed) }));
  };

  return (
    <section id="simulateur" className={`${CONTAINER} pt-16 md:pt-24 lg:pt-28`}>
      <div
        data-reveal=""
        className="landing-simulator space-y-7 rounded-[32px] border border-white/[0.09] p-[22px] sm:p-8 lg:p-11"
      >
        <div className="space-y-2.5">
          <h2 className={HEADING}>Et chez toi, il reste combien ?</h2>
          <p className={`${BODY} text-[16px]`}>
            Mets tes chiffres. Rien n&apos;est envoyé, le calcul se fait dans ton navigateur.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2 md:gap-12">
          <div className="space-y-6">
            {CONTROLS.map(({ key, label, max, step }) => (
              <div key={key} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor={`sim-${key}`}
                    className="text-[16px] font-semibold leading-snug text-white"
                  >
                    {label}
                  </label>
                  <span className="flex items-center gap-1.5 text-[#a8adb8]">
                    <input
                      id={`sim-${key}`}
                      type="text"
                      inputMode="numeric"
                      value={values[key]}
                      onChange={(event) => change(key, max, event.target.value)}
                      className="min-h-11 w-[84px] rounded-xl border border-white/20 bg-[#050608] px-2.5 text-right text-[17px] font-bold tabular-nums text-white"
                    />
                    €
                  </span>
                </div>
                <div className="flex h-11 items-center">
                  <input
                    type="range"
                    aria-label={`Régler : ${label}`}
                    min={0}
                    max={max}
                    step={step}
                    value={values[key]}
                    onChange={(event) => change(key, max, event.target.value)}
                    className="landing-range w-full"
                  />
                </div>
              </div>
            ))}
          </div>

          <div aria-live="polite" className="flex flex-col justify-center gap-[18px]">
            <div>
              <p className={BODY}>Pour vivre ce mois-ci</p>
              <p className="mt-1 text-[48px] font-extrabold leading-none tracking-[-0.04em] tabular-nums text-white lg:text-[68px]">
                {euro.format(result.living)}
              </p>
              <p className={`${BODY} mt-2`}>soit environ {euro.format(result.perDay)} par jour</p>
            </div>
            <div aria-hidden="true" className="flex h-3 gap-[3px] overflow-hidden rounded-md">
              {parts.map((part) => (
                <span
                  key={part.label}
                  style={{ flexGrow: part.value, backgroundColor: part.color }}
                />
              ))}
              <span className="bg-teal-500" style={{ flexGrow: result.living }} />
            </div>
            <dl className="text-[15px] tabular-nums">
              {parts.map((part) => (
                <div
                  key={part.label}
                  className="flex items-center gap-2.5 border-t border-white/10 py-2.5"
                >
                  <dt className="flex flex-1 items-center gap-2.5 text-[#c4c8d1]">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: part.color }}
                    />
                    {part.label}
                  </dt>
                  <dd className="font-semibold text-white">{euro.format(part.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
