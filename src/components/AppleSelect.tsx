"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface AppleSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface AppleSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AppleSelectOption[];
  placeholder?: string;
  compact?: boolean;
  floating?: boolean;
}

export function AppleSelect({
  value,
  onChange,
  options,
  placeholder = "Sélectionner...",
  compact = false,
  floating = false,
}: AppleSelectProps) {
  const [open, setOpen] = useState(false);
  const [openAbove, setOpenAbove] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const toggleOpen = () => {
    if (!open && rootRef.current) {
      const rect = rootRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenAbove(spaceBelow < 260 && spaceAbove > spaceBelow);
    }
    setOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  const dropdownPanel = open ? (
    <div
      ref={panelRef}
      className={`animate-sheet max-h-56 overflow-y-auto rounded-[18px] border border-[var(--border-strong)] bg-[var(--bg-card-solid)] p-1.5 shadow-2xl shadow-black/50 ${
        floating
          ? `absolute right-0 z-[70] min-w-[190px] ${openAbove ? "bottom-full mb-1.5" : "top-full mt-1.5"}`
          : `w-full ${openAbove ? "mb-1.5" : "mt-1.5"}`
      }`}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              onChange(opt.value);
              setOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-[12px] px-3 py-2.5 text-left transition ${
              selected
                ? "bg-[var(--brand-soft)] text-[var(--brand-strong)]"
                : "text-[var(--text-primary)] hover:bg-[var(--bg-card-hover)]"
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-[14px] font-medium">{opt.label}</p>
              {opt.hint && (
                <p className="truncate text-[11px] text-[var(--text-secondary)]">{opt.hint}</p>
              )}
            </div>
            {selected && <Check className="h-4 w-4 shrink-0 text-[var(--brand-strong)]" />}
          </button>
        );
      })}
    </div>
  ) : null;

  return (
    <div ref={rootRef} className="relative">
      {!floating && openAbove && dropdownPanel}

      <button
        type="button"
        onClick={toggleOpen}
        className={`flex w-full items-center justify-between gap-2 rounded-[14px] border border-[var(--border-subtle)] bg-[var(--bg-control)] text-left text-[var(--text-primary)] transition active:scale-[0.99] ${
          open ? "border-[var(--brand)] ring-2 ring-teal-500/20" : "hover:border-[var(--border-strong)]"
        } ${compact ? "px-3 py-2 text-[13px] font-semibold" : "px-3.5 py-2.5 text-[14px]"}`}
      >
        <span className={`truncate ${current ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}>
          {current ? current.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--brand-strong)]" : ""
          }`}
        />
      </button>

      {(floating || !openAbove) && dropdownPanel}
    </div>
  );
}
