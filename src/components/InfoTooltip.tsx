"use client";

import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";

interface InfoTooltipProps {
  label: string;
  text: string;
}

export function InfoTooltip({ label, text }: InfoTooltipProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span ref={containerRef} className="relative inline-flex items-center align-middle">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label={`Explication : ${label}`}
        aria-expanded={open}
        className="tap-area inline-flex h-4.5 w-4.5 items-center justify-center rounded-full text-[var(--text-muted)] transition hover:text-[var(--brand-strong)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/40"
      >
        <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      {open && (
        <span
          role="tooltip"
          onClick={(e) => e.stopPropagation()}
          className="animate-sheet absolute left-1/2 top-full z-50 mt-2 w-60 -translate-x-1/2 rounded-[14px] border border-[var(--border-strong)] bg-[var(--bg-card-solid)] p-3 text-left text-[11.5px] font-normal leading-relaxed text-[var(--text-secondary)] shadow-xl"
        >
          <strong className="mb-0.5 block text-[12px] font-semibold text-[var(--text-primary)]">
            {label}
          </strong>
          {text}
        </span>
      )}
    </span>
  );
}
