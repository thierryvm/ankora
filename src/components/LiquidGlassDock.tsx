"use client";

import { useRef, useState } from "react";
import { Plus, type LucideIcon } from "lucide-react";

export interface DockNavItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

interface LiquidGlassDockProps<T extends string> {
  items: DockNavItem<T>[];
  activeTab: T;
  onSelectTab: (tab: T) => void;
  onQuickAdd: () => void;
}

export function LiquidGlassDock<T extends string>({
  items,
  activeTab,
  onSelectTab,
  onQuickAdd,
}: LiquidGlassDockProps<T>) {
  // 5 emplacements égaux sur la piste interne : [item0, item1, QUICK_ADD, item2, item3]
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const hoverSlotRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lensX, setLensX] = useState<number | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  const activeSlot = (() => {
    const idx = items.findIndex((i) => i.id === activeTab);
    if (idx < 0) return 0;
    return idx < 2 ? idx : idx + 1;
  })();

  const slotToCenterPct = (slot: number) => slot * 20 + 10;

  const updatePointer = (clientX: number): number | null => {
    const el = trackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const clampedPct = Math.max(10, Math.min(90, rel * 100));
    const slot = Math.min(4, Math.max(0, Math.floor(rel * 5)));
    setLensX(clampedPct);
    if (hoverSlotRef.current !== slot) {
      hoverSlotRef.current = slot;
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(6);
        } catch {
          // ignore on iOS Safari
        }
      }
    }
    setHoverSlot(slot);
    return slot;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore on unsupported touch environments
    }
    draggingRef.current = true;
    setDragging(true);
    updatePointer(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updatePointer(e.clientX);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const targetSlot = hoverSlotRef.current ?? updatePointer(e.clientX);
    draggingRef.current = false;
    hoverSlotRef.current = null;
    setDragging(false);
    setLensX(null);
    setHoverSlot(null);

    if (targetSlot === 2) {
      onQuickAdd();
      return;
    }
    if (targetSlot !== null) {
      const itemIndex = targetSlot < 2 ? targetSlot : targetSlot - 1;
      const targetItem = items[itemIndex];
      if (targetItem) {
        onSelectTab(targetItem.id);
      }
    }
  };

  const effectiveCenterPct = dragging && lensX !== null ? lensX : slotToCenterPct(activeSlot);
  const currentHighlightedSlot = dragging && hoverSlot !== null ? hoverSlot : activeSlot;
  const overQuickAdd = dragging && hoverSlot === 2;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-3 safe-pb lg:hidden">
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{ touchAction: "none" }}
        className="apple-dock pointer-events-auto mx-auto max-w-[388px] select-none rounded-full p-1.5"
      >
        {/* Piste interne sans padding : centrage géométrique parfait sur les 5 colonnes */}
        <div ref={trackRef} className="relative grid h-[46px] grid-cols-5 items-center">
          {/* Pilule active compacte + loupe iOS 26 Liquid Glass au glisser */}
          <div
            aria-hidden="true"
            style={{
              left: `${effectiveCenterPct}%`,
              opacity: overQuickAdd ? 0 : 1,
              transform: `translate(-50%, -50%) scale(${dragging ? 1.13 : 1})`,
              transition: dragging
                ? "transform 150ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease"
                : "left 280ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              background: dragging
                ? "linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(20,184,166,0.26) 58%, rgba(255,255,255,0.14) 100%)"
                : "linear-gradient(180deg, rgba(20,184,166,0.24) 0%, rgba(20,184,166,0.12) 100%)",
              boxShadow: dragging
                ? "0 10px 24px -6px rgba(20,184,166,0.55), inset 0 1.5px 1px rgba(255,255,255,0.55), inset 0 -1px 2px rgba(20,184,166,0.32)"
                : "0 4px 12px -4px rgba(20,184,166,0.32), inset 0 1px 0 rgba(255,255,255,0.26)",
            }}
            className="pointer-events-none absolute top-1/2 z-0 h-[42px] w-[min(18.5%,68px)] rounded-full border border-white/25 backdrop-blur-md"
          />

          {/* Slots 0 & 1 */}
          {items.slice(0, 2).map((item, i) => {
            const Icon = item.icon;
            const slot = i;
            const magnified = currentHighlightedSlot === slot;
            return (
              <div
                key={item.id}
                className={`relative z-10 flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold leading-none transition-transform duration-150 ${
                  magnified
                    ? "scale-105 text-[var(--brand-strong)]"
                    : "scale-100 text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="max-w-full truncate px-1">{item.label}</span>
              </div>
            );
          })}

          {/* Slot 2 : Orbe centrale + (positionnée en absolu pour ne pas décaler la hauteur de la piste) */}
          <div className="relative z-10 flex h-full items-center justify-center">
            <div
              aria-label="Nouvelle opération"
              className={`apple-btn-primary absolute -top-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/30 transition-transform duration-150 ${
                overQuickAdd ? "scale-115 ring-4 ring-teal-400/40" : "scale-100"
              }`}
            >
              <Plus className="h-6 w-6 stroke-[2.5]" />
            </div>
          </div>

          {/* Slots 3 & 4 */}
          {items.slice(2).map((item, i) => {
            const Icon = item.icon;
            const slot = i + 3;
            const magnified = currentHighlightedSlot === slot;
            return (
              <div
                key={item.id}
                className={`relative z-10 flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold leading-none transition-transform duration-150 ${
                  magnified
                    ? "scale-105 text-[var(--brand-strong)]"
                    : "scale-100 text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="max-w-full truncate px-1">{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
