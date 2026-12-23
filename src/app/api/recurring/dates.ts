import { FREQUENCY_DIVISOR, todayBrusselsIso } from "@/lib/budget";
import type { Frequency } from "@/lib/types";

export function normalizeIsoDate(raw: unknown): string | null {
  if (!raw) return null;
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, "0");
    const d = String(raw.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return null;
}

export function advanceDueDate(isoDate: string | null, frequency: Frequency): string {
  const baseStr = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : todayBrusselsIso();
  const [y, m, d] = baseStr.split("-").map(Number);
  const step = FREQUENCY_DIVISOR[frequency] ?? 12;
  const totalMonths = m - 1 + step;
  const targetY = y + Math.floor(totalMonths / 12);
  const targetM = (totalMonths % 12) + 1;
  const maxDay = new Date(targetY, targetM, 0).getDate();
  const targetD = Math.min(d, maxDay);
  return `${targetY}-${String(targetM).padStart(2, "0")}-${String(targetD).padStart(2, "0")}`;
}
