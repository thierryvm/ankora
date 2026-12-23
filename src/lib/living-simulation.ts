export interface LivingSimulationInput {
  income: number;
  fixed: number;
  annual: number;
}

/** Below this amount left to live on, Ankora does not suggest any extra savings. */
const LIVING_FLOOR = 600;

/** Same rule as the app's smart savings: 20 % of what is left, never below the living floor. */
export function simulateLiving({ income, fixed, annual }: LivingSimulationInput) {
  const bills = Math.min(income, fixed);
  const smoothed = Math.round(annual / 12);
  const left = Math.max(0, income - bills - smoothed);
  const savings =
    left <= LIVING_FLOOR ? 0 : Math.floor(Math.min(left * 0.2, left - LIVING_FLOOR) / 5) * 5;
  const living = left - savings;
  return { bills, smoothed, savings, living, perDay: Math.round(living / 30) };
}
