import type { SmartNotificationItem } from "@/components/NotificationCenterSheet";
import {
  formatEur,
  getLocalIsoDate,
  getLocalYearMonth,
  isDailyLivingExpense,
  round2,
} from "./budget";
import { computeLivePosition } from "./live-position";
import type { BootstrapPayload } from "./types";

function dailySpending(data: BootstrapPayload, fromIso: string, toIso: string): number {
  return round2(
    data.transactions
      .filter((t) => t.occurred_on >= fromIso && t.occurred_on <= toIso)
      .filter((t) => isDailyLivingExpense(t, data.recurringItems, data.commitments))
      .reduce((sum, t) => sum + t.amount, 0)
  );
}

/** Compares this month's daily spending with an even use of the living budget. */
function describePace(data: BootstrapPayload, livingBudget: number, today: Date): string {
  if (livingBudget <= 0) return "";
  const month = getLocalYearMonth(today);
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const expected = round2((livingBudget / daysInMonth) * today.getDate());
  if (expected <= 0) return "";
  const spent = dailySpending(data, `${month}-01`, `${month}-31`);
  const left = formatEur(round2(Math.max(0, livingBudget - spent)));
  const gap = Math.round(((expected - spent) / expected) * 100);
  return gap >= 0
    ? ` Bravo : tu es ${gap} % sous ton rythme prévu, avec ${left} libres sur ton budget vie courante.`
    : ` Budget vie courante : ${left} libres (${Math.abs(gap)} % au-dessus du rythme moyen).`;
}

/** The Sunday summary promised by the switch in the notification centre. */
export function buildSundayRecap(
  data: BootstrapPayload,
  livingBudget: number,
  today: Date
): SmartNotificationItem {
  const from = new Date(today);
  from.setDate(today.getDate() - 6);
  const todayIso = getLocalIsoDate(today);
  const spent = dailySpending(data, getLocalIsoDate(from), todayIso);
  const { totalRealAvailable } = computeLivePosition(data, getLocalYearMonth(today));
  return {
    id: `notif-sunday-${todayIso}`,
    priority: "info",
    kind: "savings",
    title: "Ton bilan du dimanche",
    message: `Tu as dépensé ${formatEur(spent)} au quotidien ces 7 derniers jours. Il te reste ${formatEur(totalRealAvailable)} une fois les factures du mois payées.${describePace(data, livingBudget, today)}`,
    dueLabel: "Dimanche",
    navigateTab: "accounts",
    accountsSubView: "history",
    actionLabel: "Voir mes dépenses",
    secondaryNavigateTab: "overview",
    secondaryActionLabel: "Voir l'accueil",
  };
}
