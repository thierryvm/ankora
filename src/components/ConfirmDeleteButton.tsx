"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

interface ConfirmDeleteButtonProps {
  label: string;
  className: string;
  disabled?: boolean;
  onConfirm: () => void;
}

/** Trash button that asks for a second tap, and forgets the first one after 4 seconds. */
export function ConfirmDeleteButton({
  label,
  className,
  disabled,
  onConfirm,
}: ConfirmDeleteButtonProps) {
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (!asking) return;
    const id = window.setTimeout(() => setAsking(false), 4000);
    return () => window.clearTimeout(id);
  }, [asking]);

  if (asking) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={`Confirmer : ${label}`}
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
        className="tap-area shrink-0 rounded-full bg-[var(--red)] px-2 py-0.5 text-[10.5px] font-bold text-white disabled:opacity-50"
      >
        Confirmer ?
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={() => setAsking(true)}
      className={className}
    >
      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  );
}
