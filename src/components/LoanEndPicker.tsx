"use client";

import { AppleSelect } from "./AppleSelect";

const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

interface LoanEndPickerProps {
  /** YYYY-MM, or empty when the bill is not a loan. */
  value: string;
  onChange: (value: string) => void;
}

/** Month of the last payment, so that what is left to repay can be worked out. */
export function LoanEndPicker({ value, onChange }: LoanEndPickerProps) {
  const [year, month] = value ? value.split("-") : ["", ""];
  const thisYear = new Date().getFullYear();
  const years = new Set(Array.from({ length: 31 }, (_, i) => String(thisYear + i)));
  if (year) years.add(year);

  return (
    <div className="space-y-1.5" role="group" aria-label="Dernière mensualité du crédit">
      <p className="text-[12px] font-semibold text-[var(--text-secondary)]">
        C&apos;est un crédit ? Dernière mensualité (optionnel)
      </p>
      <div className="grid grid-cols-2 gap-2">
        <AppleSelect
          value={year}
          onChange={(next) => onChange(next ? `${next}-${month || "12"}` : "")}
          options={[
            { value: "", label: "Pas un crédit" },
            ...[...years].sort().map((y) => ({ value: y, label: y })),
          ]}
        />
        {year && (
          <AppleSelect
            value={month}
            onChange={(next) => onChange(`${year}-${next}`)}
            options={MONTHS_FR.map((label, i) => ({
              value: String(i + 1).padStart(2, "0"),
              label,
            }))}
          />
        )}
      </div>
      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
        Le reste à rembourser sera retiré de ton patrimoine net et baissera chaque mois.
      </p>
    </div>
  );
}
