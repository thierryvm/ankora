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

// Largeurs sur mesure par emplacement pour que chaque libellé respire sans jamais déborder ni paraître surdimensionné
const SLOT_PILL_WIDTHS = [66, 70, 46, 72, 82];

export function LiquidGlassDock<T extends string>({
  items,
  activeTab,
  onSelectTab,
  onQuickAdd,
}: LiquidGlassDockProps<T>) {
  // Emplacements égaux sur la piste interne : 5 slots [0, 1, +, 2, 3] ou 4 slots [0, 1, +, 2]
  const totalSlots = items.length + 1;
  const quickSlot = Math.min(2, items.length);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const hoverSlotRef = useRef<number | null>(null);
  const lastGestureRef = useRef(-1000);
  const [dragging, setDragging] = useState(false);
  const [lensX, setLensX] = useState<number | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  const activeSlot = (() => {
    const idx = items.findIndex((i) => i.id === activeTab);
    if (idx < 0) return 0;
    return idx < quickSlot ? idx : idx + 1;
  })();

  const slotStepPct = 100 / totalSlots;
  const slotToCenterPct = (slot: number) => slot * slotStepPct + slotStepPct / 2;

  const updatePointer = (clientX: number): number | null => {
    const el = trackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const minPct = slotStepPct / 2;
    const clampedPct = Math.max(minPct, Math.min(100 - minPct, rel * 100));
    const slot = Math.min(totalSlots - 1, Math.max(0, Math.floor(rel * totalSlots)));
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

  const openSlot = (slot: number) => {
    if (slot === quickSlot) {
      onQuickAdd();
      return;
    }
    const item = items[slot < quickSlot ? slot : slot - 1];
    if (item) onSelectTab(item.id);
  };

  // Keyboard and screen readers send a click without the pointer gesture handled below.
  const handleSlotClick = (slot: number, time: number) => {
    if (time - lastGestureRef.current > 500) openSlot(slot);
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

    lastGestureRef.current = e.timeStamp;
    if (targetSlot !== null) openSlot(targetSlot);
  };

  const currentHighlightedSlot = dragging && hoverSlot !== null ? hoverSlot : activeSlot;
  const effectiveCenterPct = dragging && lensX !== null ? lensX : slotToCenterPct(activeSlot);
  const overQuickAdd = dragging && hoverSlot === quickSlot;
  const baseWidth = SLOT_PILL_WIDTHS[currentHighlightedSlot] ?? 70;
  const pillWidth = dragging ? baseWidth + 8 : baseWidth;
  const pillHeight = dragging ? 48 : 42;

  return (
    <nav
      aria-label="Navigation principale"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3.5 lg:hidden"
      style={{
        paddingBottom: "max(12px, calc(env(safe-area-inset-bottom, 0px) - 14px))",
      }}
    >
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{ touchAction: "none" }}
        className="apple-dock pointer-events-auto mx-auto max-w-[404px] select-none rounded-full p-1.5"
      >
        {/* Piste interne alignée sur le nombre exact d'onglets + bouton + */}
        <div
          ref={trackRef}
          style={{ gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))` }}
          className="relative grid h-[46px] items-center"
        >
          {/* Pilule active ajustée au libellé + loupe Liquid Glass réfractive au glisser */}
          <div
            aria-hidden="true"
            style={{
              left: `${effectiveCenterPct}%`,
              width: `${pillWidth}px`,
              height: `${pillHeight}px`,
              opacity: overQuickAdd ? 0.35 : 1,
              transform: "translate(-50%, -50%)",
              transition: dragging
                ? "width 160ms cubic-bezier(0.22, 1, 0.36, 1), height 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease"
                : "left 280ms cubic-bezier(0.22, 1, 0.36, 1), width 240ms cubic-bezier(0.22, 1, 0.36, 1), height 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 180ms ease",
              background: dragging
                ? "radial-gradient(120% 100% at 50% 0%, rgba(255,255,255,0.44) 0%, rgba(45,212,191,0.28) 48%, rgba(255,255,255,0.14) 100%)"
                : "linear-gradient(180deg, rgba(20,184,166,0.24) 0%, rgba(20,184,166,0.12) 100%)",
              borderColor: dragging ? "rgba(255,255,255,0.62)" : "rgba(255,255,255,0.24)",
              boxShadow: dragging
                ? "0 12px 28px -6px rgba(20,184,166,0.62), 0 0 0 1px rgba(255,255,255,0.22), inset 0 2px 2px rgba(255,255,255,0.75), inset 0 -2px 4px rgba(13,148,136,0.35)"
                : "0 4px 12px -4px rgba(20,184,166,0.32), inset 0 1px 0 rgba(255,255,255,0.28)",
              backdropFilter: dragging ? "blur(14px) saturate(220%) brightness(1.14)" : "blur(10px)",
              WebkitBackdropFilter: dragging
                ? "blur(14px) saturate(220%) brightness(1.14)"
                : "blur(10px)",
            }}
            className="pointer-events-none absolute top-1/2 z-0 rounded-full border"
          />

          {/* Slots 0 & 1 */}
          {items.slice(0, 2).map((item, i) => {
            const Icon = item.icon;
            const slot = i;
            const isHighlighted = currentHighlightedSlot === slot;
            const underLoupe = dragging && hoverSlot === slot;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleSlotClick(slot, e.timeStamp)}
                aria-current={activeSlot === slot ? "page" : undefined}
                className={`relative z-10 flex h-full flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold leading-none transition-transform duration-150 max-[359px]:text-[9px] ${
                  underLoupe
                    ? "scale-[1.16] text-white drop-shadow-[0_1px_6px_rgba(20,184,166,0.65)]"
                    : isHighlighted
                      ? "scale-[1.03] text-[var(--brand-strong)]"
                      : "scale-100 text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}

          {/* Slot 2 : Bouton + aligné dans la piste (zéro décrochage vertical au glisser) */}
          <div className="relative z-10 flex h-full items-center justify-center">
            <button
              type="button"
              onClick={(e) => handleSlotClick(quickSlot, e.timeStamp)}
              aria-label="Nouvelle opération"
              className={`apple-btn-primary flex h-10 w-10 items-center justify-center rounded-full border border-white/35 transition-all duration-150 ${
                overQuickAdd ? "scale-110 brightness-110 ring-2 ring-white/50" : "scale-100"
              }`}
            >
              <Plus className="h-5 w-5 stroke-[2.6]" />
            </button>
          </div>

          {/* Slots 3 & 4 */}
          {items.slice(2).map((item, i) => {
            const Icon = item.icon;
            const slot = i + 3;
            const isHighlighted = currentHighlightedSlot === slot;
            const underLoupe = dragging && hoverSlot === slot;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => handleSlotClick(slot, e.timeStamp)}
                aria-current={activeSlot === slot ? "page" : undefined}
                className={`relative z-10 flex h-full flex-col items-center justify-center gap-0.5 rounded-full text-[10px] font-semibold leading-none transition-transform duration-150 max-[359px]:text-[9px] ${
                  underLoupe
                    ? "scale-[1.16] text-white drop-shadow-[0_1px_6px_rgba(20,184,166,0.65)]"
                    : isHighlighted
                      ? "scale-[1.03] text-[var(--brand-strong)]"
                      : "scale-100 text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-[18px] w-[18px]" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
