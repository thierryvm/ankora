"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

interface AppleDatePickerProps {
  value: string; // YYYY-MM-DD ou ""
  onChange: (isoDate: string) => void;
  placeholder?: string;
  allowClear?: boolean;
}

const MONTHS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

const WEEKDAYS_FR = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseIso(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function AppleDatePicker({
  value,
  onChange,
  placeholder = "Choisir une date",
  allowClear = false,
}: AppleDatePickerProps) {
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const parsed = parseIso(value);
  const initialDate = parsed ?? new Date();
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenAbove(spaceBelow < 340 && spaceAbove > spaceBelow);
    }
    setOpen((p) => !p);
  };

  useEffect(() => {
    if (!open) return;
    const base = parseIso(value) ?? new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    const raf = requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    return () => cancelAnimationFrame(raf);
  }, [open, value]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("touchstart", onOutside);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("touchstart", onOutside);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    // Lundi = 0 ... Dimanche = 6
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const formattedLabel = useMemo(() => {
    if (!parsed) return placeholder;
    return new Intl.DateTimeFormat("fr-BE", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(parsed);
  }, [parsed, placeholder]);

  const todayIso = useMemo(() => {
    const now = new Date();
    return toIso(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const yesterdayIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toIso(d.getFullYear(), d.getMonth(), d.getDate());
  }, []);

  const firstOfMonthIso = useMemo(() => {
    const d = new Date();
    return toIso(d.getFullYear(), d.getMonth(), 1);
  }, []);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth());
  };

  const calendarPanel = open ? (
    <div
      ref={panelRef}
      className={`animate-sheet w-full rounded-[20px] border border-[var(--border-strong)] bg-[var(--bg-card-solid)] p-3.5 shadow-2xl shadow-black/50 ${
        openAbove ? "mb-2" : "mt-2"
      }`}
    >
      {/* Raccourcis tactiles Apple */}
      <div className="mb-3 flex gap-1.5">
        <button
          type="button"
          onClick={() => {
            onChange(todayIso);
            setOpen(false);
          }}
          className="flex-1 rounded-[10px] bg-[var(--brand-soft)] py-1.5 text-[11px] font-semibold text-[var(--brand-strong)] transition active:scale-95"
        >
          Aujourd&apos;hui
        </button>
        <button
          type="button"
          onClick={() => {
            onChange(yesterdayIso);
            setOpen(false);
          }}
          className="flex-1 rounded-[10px] bg-[var(--bg-control)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition active:scale-95"
        >
          Hier
        </button>
        <button
          type="button"
          onClick={() => {
            onChange(firstOfMonthIso);
            setOpen(false);
          }}
          className="flex-1 rounded-[10px] bg-[var(--bg-control)] py-1.5 text-[11px] font-medium text-[var(--text-primary)] transition active:scale-95"
        >
          1er du mois
        </button>
      </div>

      {/* Navigation Mois / Année */}
      <div className="mb-2.5 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
          {MONTHS_FR[viewMonth]} {viewYear}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-control)] text-[var(--text-primary)] transition active:scale-90"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* En-tête jours de la semaine */}
      <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-[var(--text-muted)]">
        {WEEKDAYS_FR.map((wd) => (
          <span key={wd} className="py-1">
            {wd}
          </span>
        ))}
      </div>

      {/* Grille des jours */}
      <div className="grid grid-cols-7 gap-1">
        {calendarDays.map((day, idx) => {
          if (day === null) {
            return <span key={`empty-${idx}`} />;
          }
          const cellIso = toIso(viewYear, viewMonth, day);
          const isSelected = cellIso === value;
          const isToday = cellIso === todayIso;
          return (
            <button
              key={cellIso}
              type="button"
              onClick={() => {
                onChange(cellIso);
                setOpen(false);
              }}
              className={`flex h-9 w-full items-center justify-center rounded-full text-[13px] font-medium tabular-nums transition active:scale-90 ${
                isSelected
                  ? "bg-[var(--brand)] font-semibold text-white shadow-md shadow-teal-500/30"
                  : isToday
                    ? "border border-[var(--brand)] text-[var(--brand-strong)]"
                    : "text-[var(--text-primary)] hover:bg-[var(--bg-control)]"
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  ) : null;

  return (
    <div ref={rootRef} className="relative">
      {openAbove && calendarPanel}

      <div
        className={`flex w-full items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] px-3.5 py-2.5 text-[14px] transition ${
          open ? "border-[var(--brand)] ring-2 ring-teal-500/20" : "hover:border-[var(--border-strong)]"
        }`}
      >
        <button
          type="button"
          onClick={toggleOpen}
          className="flex flex-1 items-center gap-2.5 text-left"
        >
          <Calendar className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />
          <span className={parsed ? "font-medium text-[var(--text-primary)]" : "text-[var(--text-muted)]"}>
            {formattedLabel}
          </span>
        </button>

        {allowClear && value && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Effacer la date"
            className="rounded-full p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {!openAbove && calendarPanel}
    </div>
  );
}
