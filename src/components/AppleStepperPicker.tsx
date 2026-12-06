"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Minus, Plus } from "lucide-react";

interface AppleDayOfMonthPickerProps {
  value: number;
  onChange: (day: number) => void;
}

const COMMON_DAYS = [1, 5, 10, 15, 25, 28];

export function AppleDayOfMonthPicker({ value, onChange }: AppleDayOfMonthPickerProps) {
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const safeVal = Math.min(31, Math.max(1, value || 1));

  const toggleOpen = () => {
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenAbove(spaceBelow < 280 && spaceAbove > spaceBelow);
    }
    setOpen((o) => !o);
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  const gridPanel = open ? (
    <div
      ref={panelRef}
      className="animate-sheet rounded-[20px] border border-[var(--border-strong)] bg-[var(--bg-card-solid)] p-3.5 shadow-2xl shadow-black/45"
    >
      {/* Raccourcis fréquents */}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {COMMON_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => {
              onChange(d);
              setOpen(false);
            }}
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition active:scale-95 ${
              safeVal === d
                ? "bg-[var(--brand)] text-white"
                : "bg-[var(--bg-control)] text-[var(--text-secondary)]"
            }`}
          >
            {d === 1 ? "1er" : `Le ${d}`}
          </button>
        ))}
      </div>

      {/* Grille 1..31 style iOS */}
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
          const selected = d === safeVal;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                onChange(d);
                setOpen(false);
              }}
              className={`flex h-9 items-center justify-center rounded-full text-[13px] font-medium tabular-nums transition active:scale-90 ${
                selected
                  ? "bg-[var(--brand)] font-bold text-white shadow-md shadow-teal-500/30"
                  : "text-[var(--text-primary)] hover:bg-[var(--bg-control)]"
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className="space-y-2">
      {openAbove && gridPanel}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(1, safeVal - 1))}
          aria-label="Jour précédent"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <Minus className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={toggleOpen}
          className={`flex h-11 flex-1 items-center justify-between gap-2 rounded-[14px] border px-3.5 text-[14px] font-semibold transition ${
            open
              ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-strong)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)]"
          }`}
        >
          <span className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--brand-strong)]" />
            <span>
              Le {safeVal === 1 ? "1er" : safeVal} du mois
            </span>
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--text-secondary)] transition-transform ${
              open ? "rotate-180" : ""
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => onChange(Math.min(31, safeVal + 1))}
          aria-label="Jour suivant"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {!openAbove && gridPanel}
    </div>
  );
}

interface AppleNumberStepperProps {
  value: number;
  onChange: (val: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  presets?: number[];
}

export function AppleNumberStepper({
  value,
  onChange,
  min = 1,
  max = 120,
  unit = "mois",
  presets = [3, 6, 12, 24],
}: AppleNumberStepperProps) {
  const safeVal = Math.min(max, Math.max(min, value || min));

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, safeVal - 1))}
          aria-label="Diminuer"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <Minus className="h-4 w-4" />
        </button>

        <div className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3">
          <input
            type="text"
            inputMode="numeric"
            value={String(safeVal)}
            onChange={(e) => {
              const parsed = parseInt(e.target.value.replace(/\D/g, ""), 10);
              if (Number.isFinite(parsed)) {
                onChange(Math.min(max, Math.max(min, parsed)));
              }
            }}
            className="w-12 bg-transparent text-center text-[16px] font-bold tabular-nums text-[var(--text-primary)] focus:outline-none"
          />
          <span className="text-[13px] font-medium text-[var(--text-secondary)]">{unit}</span>
        </div>

        <button
          type="button"
          onClick={() => onChange(Math.min(max, safeVal + 1))}
          aria-label="Augmenter"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {presets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onChange(p)}
              className={`rounded-full px-3 py-1 text-[11px] font-semibold transition active:scale-95 ${
                safeVal === p
                  ? "bg-[var(--brand)] text-white"
                  : "bg-[var(--bg-control)] text-[var(--text-secondary)]"
              }`}
            >
              {p} {unit}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
