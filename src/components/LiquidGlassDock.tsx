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
  // 5 emplacements : [item0, item1, QUICK_ADD, item2, item3]
  const dockRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const hoverSlotRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [lensX, setLensX] = useState<number | null>(null);
  const [hoverSlot, setHoverSlot] = useState<number | null>(null);

  const activeSlot = (() => {
    const idx = items.findIndex((i) => i.id === activeTab);
    if (idx < 0) return 0;
    return idx < 2 ? idx : idx + 1; // saut au-dessus de l'orbe centrale (slot 2)
  })();

  const slotToCenterPct = (slot: number) => slot * 20 + 10;

  const updatePointer = (clientX: number): number | null => {
    const el = dockRef.current;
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
    // Capture fluide pour glisser le doigt sur toute la barre sans déclencher le scroll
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

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-3 safe-pb lg:hidden">
      <div
        ref={dockRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        style={{ touchAction: "none" }}
        className="apple-dock pointer-events-auto relative mx-auto grid max-w-md select-none grid-cols-5 items-center rounded-[30px] px-1.5 py-2"
      >
        {/* Loupe glissante iOS 26 Liquid Glass */}
        <div
          aria-hidden="true"
          style={{
            left: `${effectiveCenterPct}%`,
            transform: `translate(-50%, -50%) scale(${dragging ? 1.16 : 1})`,
            transition: dragging
              ? "transform 160ms cubic-bezier(0.22, 1, 0.36, 1)"
              : "left 300ms cubic-bezier(0.22, 1, 0.36, 1), transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
            background: dragging
              ? "linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(20,184,166,0.24) 55%, rgba(255,255,255,0.14) 100%)"
              : "linear-gradient(180deg, rgba(20,184,166,0.24) 0%, rgba(20,184,166,0.12) 100%)",
            boxShadow: dragging
              ? "0 12px 28px -6px rgba(20,184,166,0.55), inset 0 1.5px 1px rgba(255,255,255,0.55), inset 0 -1px 2px rgba(20,184,166,0.35)"
              : "0 4px 14px -4px rgba(20,184,166,0.35), inset 0 1px 0 rgba(255,255,255,0.28)",
          }}
          className="pointer-events-none absolute top-1/2 z-0 h-[48px] w-[19%] rounded-[22px] border border-white/30 backdrop-blur-md"
        />

        {/* Slots 0 & 1 */}
        {items.slice(0, 2).map((item, i) => {
          const Icon = item.icon;
          const slot = i;
          const magnified = currentHighlightedSlot === slot;
          return (
            <div
              key={item.id}
              className={`relative z-10 flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-semibold transition-transform duration-150 ${
                magnified
                  ? "scale-110 text-[var(--brand-strong)]"
                  : "scale-100 text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span>{item.label}</span>
            </div>
          );
        })}

        {/* Slot 2 : Orbe centrale + */}
        <div className="relative z-10 flex justify-center">
          <div
            aria-label="Nouvelle opération"
            className={`apple-btn-primary -mt-5 flex h-13 w-13 items-center justify-center rounded-full border border-white/30 transition-transform duration-150 ${
              dragging && hoverSlot === 2 ? "scale-115 ring-4 ring-teal-400/35" : "scale-100"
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
              className={`relative z-10 flex flex-col items-center gap-0.5 py-1.5 text-[10px] font-semibold transition-transform duration-150 ${
                magnified
                  ? "scale-110 text-[var(--brand-strong)]"
                  : "scale-100 text-[var(--text-secondary)]"
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span>{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
